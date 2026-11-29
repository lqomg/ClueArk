# ClueArk / 观枢 · 图标正式导出（定稿 S3 柔色环加点）

## 色板
| 角色 | Hex |
|------|-----|
| 底 | `#0F0F11` |
| 形（环 / 芯） | `#F2EFE9` |
| 红点（线索） | `#C62828` |

## 文件
| 文件 | 用途 |
|------|------|
| `clueark-icon.svg` | App 主标矢量（含圆角底） |
| `clueark-mark.svg` | 透明底 mark，可叠任意底 |
| `clueark-favicon.svg` | Favicon 源（几何略加粗，保 16px） |
| `clueark-icon-1024.png` | App / 商店 master |
| `clueark-icon-1024.jpg` | 预览 |
| `favicon-32.png` / `favicon-16.png` | 站点图标 |
| `favicon.ico` | 含 32+16 |

## 注意
- iOS/Android 会再套系统圆角；master 已含近似 squircle，也可只用 mark 交给系统蒙版。
- 16px 使用 `clueark-favicon.svg` 几何，勿直接把 1024 缩到 16 而不校对红点。
