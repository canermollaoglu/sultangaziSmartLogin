import Foundation
import CoreGraphics
import ImageIO
let src = URL(fileURLWithPath: CommandLine.arguments[1]) as CFURL
let out = URL(fileURLWithPath: CommandLine.arguments[2])
let W = Int(CommandLine.arguments[3])!, H = Int(CommandLine.arguments[4])!
let isrc = CGImageSourceCreateWithURL(src, nil)!
let img = CGImageSourceCreateImageAtIndex(isrc, 0, nil)!
var buf = [UInt8](repeating: 0, count: W * H * 4)
let ctx = CGContext(data: &buf, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W * 4,
                    space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
ctx.interpolationQuality = .high
ctx.draw(img, in: CGRect(x: 0, y: 0, width: W, height: H))
try Data(buf).write(to: out)
print("ok", img.width, img.height)
