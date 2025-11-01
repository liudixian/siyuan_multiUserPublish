---
trigger: manual
---

开发指南：.github\CONTRIBUTING_zh_CN.md


# 编译内核
```
Set-Location 'D:\Projects\siyuan-20251017-dev2\kernel'; $env:CGO_ENABLED=1; go build --tags fts5 -v -o "../app/kernel/SiYuan-Kernel.exe" -ldflags "-s -w -H=windowsgui" .
```

启动内核：
```
Set-Location 'D:\Projects\siyuan-20251017-dev2\app'; .\kernel\SiYuan-Kernel.exe --port 6806 --wd "D:/Projects/siyuan-20251017-dev2/app" --mode dev
```