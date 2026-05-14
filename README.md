# openk8s — A terminal UI for Kubernetes

Navigate and manage Kubernetes resources from your terminal.

## Prerequisites

- [kubectl](https://kubernetes.io/docs/tasks/tools/) installed and configured
- [Bun](https://bun.sh) (only needed for source/dev installation)

## Installation

### npm global (requires Bun)

```bash
npm install -g openk8s
# or
bun install -g openk8s
```

### Run directly without installing

```bash
bunx openk8s
```

### Standalone binary (no runtime needed)

Download the latest binary from [releases](https://github.com/anomalyco/openk8s/releases), or build it yourself:

```bash
bun run build
./dist/openk8s
```

### From source

```bash
git clone https://github.com/anomalyco/openk8s
cd openk8s
bun install
bun run dev
```
