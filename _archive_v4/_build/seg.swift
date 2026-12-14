import Foundation
import Vision
import CoreImage
import AppKit

let src = URL(fileURLWithPath: CommandLine.arguments[1])
let outPng = URL(fileURLWithPath: CommandLine.arguments[2])
let outJson = URL(fileURLWithPath: CommandLine.arguments[3])
let targetW = CGFloat(Double(CommandLine.arguments[4]) ?? 720)

guard let ci = CIImage(contentsOf: src) else { fatalError("cannot read image") }
let W = ci.extent.width, H = ci.extent.height
let handler = VNImageRequestHandler(ciImage: ci, options: [:])
let seg = VNGeneratePersonSegmentationRequest()
seg.qualityLevel = .accurate
seg.outputPixelFormat = kCVPixelFormatType_OneComponent8
let face = VNDetectFaceLandmarksRequest()
try handler.perform([seg, face])

guard let pb = seg.results?.first?.pixelBuffer else { fatalError("no mask") }
var mask = CIImage(cvPixelBuffer: pb)
mask = mask.transformed(by: CGAffineTransform(scaleX: W / mask.extent.width, y: H / mask.extent.height))
let clear = CIImage(color: CIColor(red: 0, green: 0, blue: 0, alpha: 0)).cropped(to: ci.extent)
var out = ci.applyingFilter("CIBlendWithMask", parameters: [kCIInputBackgroundImageKey: clear, kCIInputMaskImageKey: mask])
let s = targetW / W
out = out.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: s, kCIInputAspectRatioKey: 1.0])
let ctx = CIContext()
try ctx.writePNGRepresentation(of: out, to: outPng, format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)

// landmarks -> normalized, origin top-left
var dict: [String: [[Double]]] = [:]
if let obs = face.results?.first, let lm = obs.landmarks {
  let size = CGSize(width: W, height: H)
  func pts(_ r: VNFaceLandmarkRegion2D?) -> [[Double]] {
    guard let r = r else { return [] }
    return r.pointsInImage(imageSize: size).map { [Double($0.x / W), Double(1 - $0.y / H)] }
  }
  dict["faceContour"] = pts(lm.faceContour)
  dict["nose"] = pts(lm.nose)
  dict["noseCrest"] = pts(lm.noseCrest)
  dict["outerLips"] = pts(lm.outerLips)
  dict["innerLips"] = pts(lm.innerLips)
  dict["leftEye"] = pts(lm.leftEye)
  dict["rightEye"] = pts(lm.rightEye)
  dict["leftEyebrow"] = pts(lm.leftEyebrow)
  dict["rightEyebrow"] = pts(lm.rightEyebrow)
  let bb = obs.boundingBox
  dict["faceBox"] = [[Double(bb.minX), Double(1 - bb.maxY)], [Double(bb.maxX), Double(1 - bb.minY)]]
}
let data = try JSONSerialization.data(withJSONObject: dict, options: [.sortedKeys])
try data.write(to: outJson)
print("ok", W, H, Int(W * s), Int(H * s), (face.results?.count ?? 0))
