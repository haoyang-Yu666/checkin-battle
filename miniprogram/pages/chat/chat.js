const cloud = require('../../utils/cloud.js')
const app = getApp()

Page({
  data: {
    roomId: '',
    messages: [],
    inputText: '',
    sending: false
  },

  onLoad: function (options) {
    if (options.roomId) {
      this.setData({ roomId: options.roomId })
      this.loadMessages()
    }
  },

  loadMessages: async function () {
    try {
      const data = await cloud.callFunction('sendMessage', {
        roomId: this.data.roomId,
        action: 'list'
      }, { showLoading: false })
      this.setData({ messages: data.messages || [] })
      this.scrollToBottom()
    } catch (err) {
      console.error('加载消息失败', err)
    }
  },

  onInputChange: function (e) {
    this.setData({ inputText: e.detail.value })
  },

  onSend: async function () {
    const text = this.data.inputText.trim()
    if (!text) return

    this.setData({ sending: true })

    try {
      await cloud.callFunction('sendMessage', {
        roomId: this.data.roomId,
        content: text
      }, { showLoading: false })

      // 本地追加消息
      const userInfo = app.globalData.userInfo || {}
      this.setData({
        messages: this.data.messages.concat([{
          user_id: app.globalData.openid,
          user_nickname: userInfo.nickname || '我',
          user_avatarUrl: userInfo.avatarUrl || '',
          content: text,
          isSelf: true,
          createdAt: new Date()
        }]),
        inputText: '',
        sending: false
      })
      this.scrollToBottom()
    } catch (err) {
      this.setData({ sending: false })
    }
  },

  scrollToBottom: function () {
    wx.createSelectorQuery().select('.message-list').boundingClientRect((rect) => {
      wx.pageScrollTo({ scrollTop: rect.height + 1000 })
    }).exec()
  },

  onPullDownRefresh: function () {
    this.loadMessages().then(() => wx.stopPullDownRefresh())
  }
})
