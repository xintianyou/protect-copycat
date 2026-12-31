// Run from repository root with swift tools/field-budget.swift assets/battlefields*/*.jpg
import Foundation
import ImageIO

print("path,bytes,width,height,rgbaBytes,firstMs,warmMedianMs")
for path in CommandLine.arguments.dropFirst() {
    var times = [Double]()
    var w = 0, h = 0, bytes = 0
    for _ in 0...5 {
        autoreleasepool {
            let start = DispatchTime.now().uptimeNanoseconds
            let data = try! Data(contentsOf: URL(fileURLWithPath: path))
            let source = CGImageSourceCreateWithData(data as CFData, nil)!
            let opts = [kCGImageSourceShouldCacheImmediately: true] as CFDictionary
            let image = CGImageSourceCreateImageAtIndex(source, 0, opts)!
            w = image.width
            h = image.height
            bytes = data.count
            times.append(Double(DispatchTime.now().uptimeNanoseconds - start) / 1e6)
        }
    }
    print("\(path),\(bytes),\(w),\(h),\(4*w*h),\(times[0]),\(times.dropFirst().sorted()[2])")
}
