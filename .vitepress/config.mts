import { defineConfig } from 'vitepress'
import { teekConfig } from './teekConfig'

// https://vitepress.dev/reference/site-config
export default defineConfig({
    base: '/',
    srcExclude: ['README.md'],
    extends: teekConfig,
    title: '小枫_QWQ 项目文档站',
    description: '此站点汇集了小枫_QWQ https://xiaofengqwq.com/ 所有项目的相关文档或者其他文档资料',
    themeConfig: {
        // https://vitepress.dev/reference/default-theme-config
        search: {
            provider: 'local'
        },

        nav: [
            { text: '首页', link: '/' },
            { text: '文档', link: '/docs' },
            { text: '关于', link: '/about' },
        ],

        sidebar: {
            '/XQFGameHub/md组件/': [
                {
                    text: '聊天室 MD 组件',
                    items: [
                        { text: '聊天室 MD 格式完整教程（v3 标准）', link: '/XQFGameHub/md组件/01.v3MD格式完整教程' },
                        { text: 'v3 MD 按钮功能文档', link: '/XQFGameHub/md组件/02.v3MD按钮与点击限制' },
                        { text: 'v3 MD 完整功能演示', link: '/XQFGameHub/md组件/03.v3MD完整演示' },
                        { text: 'v3 游戏模板（骰子·猜拳·谁是卧底）', link: '/XQFGameHub/md组件/04.v3游戏模板（骰子·猜拳·谁是卧底）' },
                        { text: 'v3 高级组件教程（画板·动作链）', link: '/XQFGameHub/md组件/05.v3高级组件教程（画板·动作链）' },
                    ]
                },
            ],
            '/XQFGameHub/api接口/': [
                {
                    text: 'API 接口文档',
                    items: [
                        { text: 'Bot 开发文档', link: '/XQFGameHub/api接口/Bot开发文档' },
                        { text: '积木（Brick）开发文档', link: '/XQFGameHub/api接口/积木开发文档' },
                        { text: 'OAuth 2.0 授权文档', link: '/XQFGameHub/api接口/OAuth2.0授权文档' },
                    ]
                },
            ],
            '/XQF授权平台/': [
                {
                    text: 'XQF 授权平台',
                    items: [
                        { text: '项目首页', link: '/XQF授权平台/' },
                        { text: '插件机制', link: '/XQF授权平台/01.插件机制' },
                    ]
                },
            ],
            '/WorkCode插件开发文档/': [
                {
                    text: 'WorkCode 插件开发文档（第三方项目）',
                    items: [
                        { text: '文档首页', link: '/WorkCode插件开发文档/' },
                        { text: 'Manifest 配置', link: '/WorkCode插件开发文档/manifest' },
                        { text: '链式调用与异步处理', link: '/WorkCode插件开发文档/chain-and-async' },
                        { text: 'debug 调试模块', link: '/WorkCode插件开发文档/modules/debug' },
                        { text: 'event 事件订阅模块', link: '/WorkCode插件开发文档/modules/event' },
                        { text: 'editor 编辑器模块', link: '/WorkCode插件开发文档/modules/editor' },
                        { text: 'layer 弹窗与提示模块', link: '/WorkCode插件开发文档/modules/layer' },
                        { text: 'fs 文件系统模块', link: '/WorkCode插件开发文档/modules/fs' },
                        { text: 'container 容器模块', link: '/WorkCode插件开发文档/modules/container' },
                    ]
                },
            ]
        },

        socialLinks: [
            { icon: 'github', link: 'https://github.com/XiaoFeng-QWQ/' }
        ]
    }
})
