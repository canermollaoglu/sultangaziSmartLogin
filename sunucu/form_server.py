#!/usr/bin/env python3
"""Sultangazi Smart iletişim formu servisi.

POST /api/iletisim ile gelen formu denetler ve e-posta olarak gönderir.
Ek paket gerektirmez (Python 3.8+). Yalnızca 127.0.0.1'i dinler; dışarıya
nginx/Apache üzerinden açılır. Ayarlar ortam değişkenlerinden okunur
(form.env.example). Form içeriği diske ve günlüğe yazılmaz.
"""
import json
import logging
import os
import re
import smtplib
import ssl
import sys
import threading
import time
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PATH = "/api/iletisim"
MAX_BODY = 32 * 1024
WINDOW, PER_IP, TOTAL = 600, 5, 60  # 10 dakikada IP başına 5, toplam 60 mesaj
SUBJECTS = {
    "is-ortakligi": "İş Ortaklığı",
    "vatandas": "Vatandaş",
    "belediyecilik": "Belediyecilik",
    "akilli-sehirler": "Akıllı Şehirler",
    "teknik": "Teknik destek",
}
EMAIL = re.compile(r"[A-Za-z0-9._%+\-]+@(?:[A-Za-z0-9\-]+\.)+[A-Za-z0-9\-]{2,}")
log = logging.getLogger("form")


def load_config():
    env = os.environ.get
    cfg = {
        "host": env("SMTP_HOST", ""), "port": int(env("SMTP_PORT") or 587),
        "security": (env("SMTP_SECURITY") or "starttls").lower(),
        "user": env("SMTP_USER", ""), "password": env("SMTP_PASSWORD", ""),
        "to": env("MAIL_TO", ""), "from": env("MAIL_FROM", ""),
        "origins": {o.strip().rstrip("/") for o in env("ALLOWED_ORIGINS", "").split(",") if o.strip()},
        "listen": int(env("LISTEN_PORT") or 8090),
    }
    names = {"host": "SMTP_HOST", "to": "MAIL_TO", "from": "MAIL_FROM", "origins": "ALLOWED_ORIGINS"}
    missing = [n for k, n in names.items() if not cfg[k]]
    if missing:
        sys.exit("Eksik ayar: " + ", ".join(missing))
    if cfg["security"] not in ("starttls", "ssl", "none"):
        sys.exit("SMTP_SECURITY starttls, ssl ya da none olmalı")
    return cfg


def validate(data):
    """(temiz veri, hatalı alanlar) döndürür."""
    def text(key, limit, multiline=False):
        value = data.get(key)
        if not isinstance(value, str) or len(value) > limit:
            return ""
        value = value.strip()
        return value.replace("\r\n", "\n") if multiline else re.sub(r"[\x00-\x1f\x7f]+", " ", value)

    out = {
        "name": text("name", 100), "email": text("email", 150), "phone": text("phone", 25),
        "subject": text("subject", 40), "message": text("message", 3000, True),
    }
    bad = []
    if len(out["name"]) < 2:
        bad.append("name")
    if not EMAIL.fullmatch(out["email"]):
        bad.append("email")
    if data.get("phone") and not (re.fullmatch(r"[\d\s()+\-]+", out["phone"]) and len(re.sub(r"\D", "", out["phone"])) >= 10):
        bad.append("phone")
    if out["subject"] not in SUBJECTS:
        bad.append("subject")
    if len(out["message"]) < 10:
        bad.append("message")
    if data.get("kvkk") is not True:
        bad.append("kvkk")
    return out, bad


def send_mail(cfg, d):
    subject = SUBJECTS[d["subject"]]
    msg = EmailMessage()
    msg["Subject"] = "[Sultangazi Smart] %s: %s" % (subject, d["name"])
    msg["From"] = formataddr(("Sultangazi Smart İletişim Formu", cfg["from"]))
    msg["To"] = cfg["to"]
    msg["Reply-To"] = formataddr((d["name"], d["email"]))
    msg["Date"] = formatdate(localtime=True)
    msg["Message-ID"] = make_msgid(domain=cfg["from"].split("@")[-1])
    msg.set_content(
        "Ad soyad: %s\nE-posta: %s\nTelefon: %s\nKonu: %s\nKVKK metni okundu: Evet\n\n%s\n"
        % (d["name"], d["email"], d["phone"] or "-", subject, d["message"]))
    ctx = ssl.create_default_context()
    if cfg["security"] == "ssl":
        smtp = smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=15, context=ctx)
    else:
        smtp = smtplib.SMTP(cfg["host"], cfg["port"], timeout=15)
    with smtp:
        if cfg["security"] == "starttls":
            smtp.starttls(context=ctx)
        if cfg["user"]:
            smtp.login(cfg["user"], cfg["password"])
        smtp.send_message(msg)


class Limiter:
    def __init__(self):
        self.hits, self.lock = [], threading.Lock()

    def allow(self, ip):
        now = time.monotonic()
        with self.lock:
            self.hits = [h for h in self.hits if now - h[0] < WINDOW]
            if len(self.hits) >= TOTAL or sum(1 for h in self.hits if h[1] == ip) >= PER_IP:
                return False
            self.hits.append((now, ip))
            return True


class Handler(BaseHTTPRequestHandler):
    cfg, limiter = None, None
    timeout = 15
    server_version, sys_version = "form", ""

    def reply(self, code, **body):
        raw = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(raw)
        self.close_connection = True

    def do_POST(self):
        if self.path != PATH:
            return self.reply(404, error="not_found")
        if self.headers.get("Origin", "").rstrip("/") not in self.cfg["origins"]:
            return self.reply(403, error="origin")
        if self.headers.get_content_type() != "application/json":
            return self.reply(415, error="content_type")
        length = self.headers.get("Content-Length", "")
        if not length.isdigit() or int(length) > MAX_BODY:
            return self.reply(413, error="size")
        try:
            data = json.loads(self.rfile.read(int(length)))
        except ValueError:
            data = None
        if not isinstance(data, dict):
            return self.reply(400, error="json")
        clean, bad = validate(data)
        if bad:
            return self.reply(422, error="fields", fields=bad)
        # Servis yalnızca yerelden erişilebilir; X-Real-IP başlığını nginx yazar.
        if not self.limiter.allow(self.headers.get("X-Real-IP") or self.client_address[0]):
            return self.reply(429, error="rate")
        try:
            send_mail(self.cfg, clean)
        except (OSError, smtplib.SMTPException, ValueError) as e:
            log.error("E-posta gönderilemedi: %s", type(e).__name__)
            return self.reply(502, error="mail")
        log.info("Mesaj iletildi")
        self.reply(200, ok=True)

    def log_message(self, *args):  # IP ve istek ayrıntısı günlüğe yazılmasın
        pass


def main():
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    Handler.cfg, Handler.limiter = load_config(), Limiter()
    server = ThreadingHTTPServer(("127.0.0.1", Handler.cfg["listen"]), Handler)
    log.info("Dinleniyor: 127.0.0.1:%d", Handler.cfg["listen"])
    server.serve_forever()


if __name__ == "__main__":
    main()
