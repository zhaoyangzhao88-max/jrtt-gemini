# .docx ZIP 媒体结构逆向审计报告

> 生成时间：2026/6/26 07:35:13

## 基本信息

| 属性 | 值 |
|------|----|
| 文件名 | `20260625_高考查分名场面刷屏，为什么我们年年看，年年还是哭了.docx` |
| 文件大小 | 494.7 KB |
| ZIP 总条目 | 26 |
| 核心结构 | ✅ 通过 |

## 核心结构校验

| 文件 | 状态 |
|------|------|
| `[Content_Types].xml` | ✅ 存在 |
| `word/document.xml` | ✅ 存在 |

## 媒体资源 (`word/media/`)

共 **3** 张图片：

| # | 文件名 | 解压后大小 |
|---|--------|-----------|
| 1 | `5fcd471456a6b11d23660950297f512502fb8a12.jpg` | 124.8 KB |
| 2 | `89ffe1c38dd28b20bb8726efdffebb879c5b9f43.jpg` | 241.4 KB |
| 3 | `bcf8f7816e1e9f44f2a0ef8beabc2d91321076e7.jpg` | 119.4 KB |

## 关系文件 (.rels)

| 文件 |
|------|
| `_rels/.rels` |
| `word/_rels/comments.xml.rels` |
| `word/_rels/document.xml.rels` |
| `word/_rels/endnotes.xml.rels` |
| `word/_rels/fontTable.xml.rels` |
| `word/_rels/footnotes.xml.rels` |

## word/ 子目录

| 目录 |
|------|
| `word//` |
| `word/_rels/` |
| `word/media/` |

## 完整 ZIP 文件树

```
├─ 📄 [Content_Types].xml
├─ 📁 _rels (2 项)
│  ├─ 📄 
│  └─ 📄 .rels
├─ 📁 docProps (4 项)
│  ├─ 📄 
│  ├─ 📄 app.xml
│  ├─ 📄 core.xml
│  └─ 📄 custom.xml
└─ 📁 word (11 项)
   ├─ 📄 
   ├─ 📁 _rels (6 项)
   │  ├─ 📄 
   │  ├─ 📄 comments.xml.rels
   │  ├─ 📄 document.xml.rels
   │  ├─ 📄 endnotes.xml.rels
   │  ├─ 📄 fontTable.xml.rels
   │  └─ 📄 footnotes.xml.rels
   ├─ 📄 comments.xml
   ├─ 📄 document.xml
   ├─ 📄 endnotes.xml
   ├─ 📄 fontTable.xml
   ├─ 📄 footnotes.xml
   ├─ 📁 media (4 项)
   │  ├─ 📄 
   │  ├─ 📄 5fcd471456a6b11d23660950297f512502fb8a12.jpg
   │  ├─ 📄 89ffe1c38dd28b20bb8726efdffebb879c5b9f43.jpg
   │  └─ 📄 bcf8f7816e1e9f44f2a0ef8beabc2d91321076e7.jpg
   ├─ 📄 numbering.xml
   ├─ 📄 settings.xml
   └─ 📄 styles.xml
```

## 审计结论

🎉 **[PASS]** 核心 Word 规范结构完整。

🖼 媒体资源：**3** 张图片已正确打包至 `word/media/` 目录。

