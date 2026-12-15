# 文档目录

`docs/` 维护当前项目事实与长期研发规范；迭代历史见根目录 `specs/`。按任务渐进阅读，无需一次加载全部专题。

## 开发规范

- [研发流程与 Spec Kit](development/研发流程.md)：工具、语言、流程选择及文档生命周期。
- [测试规范](development/测试规范.md)：增量单测要求、隔离与报告。
- [编码规范](development/编码规范.md)：可读性、命名、注释与适度设计。
- [Git 协作规范](development/git协作规范.md)：分支、提交、PR 和本地提交钩子。

## 项目现状

- [代码结构与模块职责](architecture/代码结构.md)：模块边界与职责入口。
- [核心运行流程](architecture/核心运行流程.md)：MIDI、IPC、SQLite、USB HID 与固件之间的数据流及协议边界。
- [MIDI 文件播放](architecture/MIDI文件播放.md)：本地文件解析、音源、播放控制和硬件/视觉同步。
- [动画与性能](architecture/动画与性能.md)：共享动画时钟、Canvas/WebGL 方案边界及可复现性能评估方法。

## 其他入口

- 硬件接线文件：[hardware/](hardware/)；README 图片资源：[assets/](assets/)。
- 用户安装、使用、硬件和烧录：[中文 README](../README.md)、[English README](../README_EN.md)。
- Spec Kit 项目级规则：[项目宪章](../.specify/memory/constitution.md)。

新增专题子目录时，先放置本地索引，再从本文登记入口。文档只维护其职责范围内的信息。
