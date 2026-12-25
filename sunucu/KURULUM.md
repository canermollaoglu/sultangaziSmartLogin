# İletişim formu kurulumu (Linux)

Gerekenler: Python 3.8+, systemd, nginx (veya Apache) ve bir SMTP hesabı.

## 1. Servisi kurun

Bu klasörün içindeyken:

```bash
sudo install -D -m 644 form_server.py /opt/sultangazi-form/form_server.py
sudo install -m 600 form.env.example /etc/sultangazi-form.env
sudo nano /etc/sultangazi-form.env      # alanları doldurun
sudo install -m 644 sultangazi-form.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now sultangazi-form
systemctl status sultangazi-form
```

## 2. nginx'e ekleyin

Sitenin `server { }` bloğuna:

```nginx
location = /api/iletisim {
    proxy_pass http://127.0.0.1:8090;
    proxy_set_header X-Real-IP $remote_addr;
    client_max_body_size 32k;
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

Apache kullanıyorsanız (`proxy`, `proxy_http`, `headers` modülleriyle):

```apache
RequestHeader set X-Real-IP "expr=%{REMOTE_ADDR}"
ProxyPass "/api/iletisim" "http://127.0.0.1:8090/api/iletisim"
```

## 3. Deneyin

Sitedeki formu doldurup gönderin. Sorun olursa: `journalctl -u sultangazi-form -n 50`

## Notlar

- Web klasörüne yalnızca `*.html` ve `assets/` kopyalanmalı; `.git`, `_build`, `_archive_v4` ve `sunucu` kopyalanmamalı.
- Site HTTPS ile yayınlanmalı; form kişisel veri taşır.
- 10 dakikada bir IP'den en çok 5, toplamda 60 mesaj kabul edilir.
- Konu listesi değişirse `iletisim.html` ile birlikte `form_server.py` içindeki `SUBJECTS` de güncellenmeli.
