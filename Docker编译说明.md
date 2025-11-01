# Docker 版本编译说明

## 前置要求

1. **安装 Docker**
   - Windows: 安装 Docker Desktop
   - Linux: 安装 Docker Engine
   - macOS: 安装 Docker Desktop

2. **确保 Docker 正常运行**
   ```bash
   docker --version
   docker ps
   ```

## 编译 Docker 镜像

### 方法一：直接使用 Dockerfile 编译（推荐）

在项目根目录执行：

```bash
docker build -t siyuan:latest .
```

### 方法二：指定标签编译

```bash
docker build -t siyuan:v1.0.0 .
```

### 方法三：编译多平台镜像（需要 buildx）

如果需要编译支持多个架构的镜像：

```bash
# 启用 buildx（如果尚未启用）
docker buildx create --use

# 编译多平台镜像（amd64, arm64, arm/v7, arm/v8）
docker buildx build --platform linux/amd64,linux/arm64,linux/arm/v7,linux/arm/v8 -t siyuan:latest .
```

**注意**：多平台编译通常需要较长时间和更多资源。

## Dockerfile 构建流程说明

当前 Dockerfile 使用多阶段构建：

### 阶段 1: NODE_BUILD（前端构建）
- 基础镜像：`node:21`
- 安装依赖并构建前端代码
- 执行 `pnpm install` 和 `pnpm run build`

### 阶段 2: GO_BUILD（内核编译）
- 基础镜像：`golang:1.24-alpine`
- 设置 `CGO_ENABLED=1` 以支持 SQLite
- 编译内核：`go build --tags fts5 -v -ldflags "-s -w"`
- 复制必要的文件到 `/opt/siyuan/`

### 阶段 3: 最终镜像
- 基础镜像：`alpine:latest`
- 最小化镜像，只包含运行时需要的文件
- 暴露端口 `6806`

## 运行 Docker 容器

### 基本运行命令

```bash
docker run -d \
  -v /path/to/workspace:/siyuan/workspace \
  -p 6806:6806 \
  -e PUID=1000 \
  -e PGID=1000 \
  siyuan:latest \
  --workspace=/siyuan/workspace \
  --accessAuthCode=your_auth_code
```

### 参数说明

- `-v /path/to/workspace:/siyuan/workspace`: 挂载工作空间目录
- `-p 6806:6806`: 映射端口（宿主机:容器）
- `-e PUID=1000`: 用户 ID（可选，默认 1000）
- `-e PGID=1000`: 组 ID（可选，默认 1000）
- `--workspace`: 容器内工作空间路径
- `--accessAuthCode`: 访问授权码（**必须设置，否则不安全**）

### 使用环境变量（替代命令行参数）

```bash
docker run -d \
  -v /path/to/workspace:/siyuan/workspace \
  -p 6806:6806 \
  -e PUID=1000 \
  -e PGID=1000 \
  -e SIYUAN_WORKSPACE_PATH=/siyuan/workspace \
  -e SIYUAN_ACCESS_AUTH_CODE=your_auth_code \
  siyuan:latest
```

### Windows 路径示例

```powershell
docker run -d `
  -v D:\siyuan-workspace:/siyuan/workspace `
  -p 6806:6806 `
  -e PUID=1000 `
  -e PGID=1000 `
  siyuan:latest `
  --workspace=/siyuan/workspace `
  --accessAuthCode=your_auth_code
```

## 使用 Docker Compose（推荐）

创建 `docker-compose.yml` 文件：

```yaml
version: "3.9"
services:
  siyuan:
    image: siyuan:latest
    # 如果使用本地构建的镜像：
    # build: .
    container_name: siyuan
    restart: unless-stopped
    ports:
      - "6806:6806"
    volumes:
      - ./siyuan-workspace:/siyuan/workspace
    environment:
      - PUID=1000
      - PGID=1000
      - SIYUAN_WORKSPACE_PATH=/siyuan/workspace
      - SIYUAN_ACCESS_AUTH_CODE=your_auth_code
    command: --workspace=/siyuan/workspace --accessAuthCode=your_auth_code
```

启动服务：

```bash
docker-compose up -d
```

停止服务：

```bash
docker-compose down
```

查看日志：

```bash
docker-compose logs -f
```

## 编译优化建议

### 1. 使用 .dockerignore

创建或检查 `.dockerignore` 文件，排除不必要的文件：

```
node_modules/
.git/
*.md
!README.md
.siyuan/
temp/
*.log
```

### 2. 利用 Docker 缓存

Dockerfile 中依赖安装步骤在前，代码复制在后，这样可以最大程度利用缓存。

### 3. 多阶段构建优化

当前 Dockerfile 已经使用多阶段构建，最终镜像很小（基于 alpine）。

## 验证镜像

编译完成后，可以验证镜像：

```bash
# 查看镜像
docker images | grep siyuan

# 查看镜像详细信息
docker inspect siyuan:latest

# 测试运行（交互式）
docker run -it --rm siyuan:latest /bin/sh
```

## 推送镜像到仓库（可选）

如果需要推送到 Docker Hub 或其他仓库：

```bash
# 登录
docker login

# 打标签
docker tag siyuan:latest your-username/siyuan:latest

# 推送
docker push your-username/siyuan:latest
```

## 常见问题

### 1. 编译时内存不足

如果遇到内存不足，可以：
- 增加 Docker 的内存限制（Docker Desktop 设置中）
- 使用 `--memory` 限制构建时的内存使用

### 2. CGO 编译错误

确保 Dockerfile 中：
- `CGO_ENABLED=1`
- 安装了 `gcc` 和 `musl-dev`（在 GO_BUILD 阶段）

### 3. 前端构建失败

检查：
- Node.js 版本是否兼容（需要 Node 21）
- pnpm 是否正确安装
- 网络是否能访问 npm registry

### 4. 容器启动失败

检查：
- 端口是否被占用：`netstat -an | grep 6806`
- 工作空间路径是否正确
- 访问授权码是否设置

## 编译时间预估

- 前端构建：5-15 分钟（取决于网络和机器性能）
- 内核编译：2-5 分钟
- 总体时间：约 10-20 分钟（首次编译，后续利用缓存会更快）

## 注意事项

1. **首次编译时间较长**：需要下载基础镜像和依赖
2. **网络要求**：需要访问 npm registry 和 Go modules
3. **磁盘空间**：确保有足够的磁盘空间（建议至少 5GB）
4. **访问授权码**：生产环境务必设置强密码
5. **数据持久化**：工作空间必须使用 volume 挂载，否则数据会丢失

## 快速开始

```bash
# 1. 编译镜像
docker build -t siyuan:latest .

# 2. 创建工作空间目录
mkdir -p ./siyuan-workspace

# 3. 运行容器
docker run -d \
  -v $(pwd)/siyuan-workspace:/siyuan/workspace \
  -p 6806:6806 \
  siyuan:latest \
  --workspace=/siyuan/workspace \
  --accessAuthCode=change_this_password

# 4. 访问
# 打开浏览器访问 http://localhost:6806
```

