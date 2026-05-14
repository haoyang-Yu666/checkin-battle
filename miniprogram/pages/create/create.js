const app = getApp()
const cloud = require('../../utils/cloud.js')

// 模板对应的 emoji 映射
const THEME_EMOJI_MAP = {
  '早起': 'sun',
  '运动': 'run',
  '学习': 'book',
  '阅读': 'read',
  '健身': 'muscle',
  '背单词': 'abc',
  '21天早起局': 'sun',
  '7天健身局': 'muscle',
  '14天阅读局': 'read',
  '期末复习局': 'book'
}

Page({
  data: {
    // 模板
    templates: [
      { icon: 'sun', title: '21天早起局', duration: 21, deadline: '08:00', bet: 50 },
      { icon: 'muscle', title: '7天健身局', duration: 7, deadline: '23:59', bet: 30 },
      { icon: 'read', title: '14天阅读局', duration: 14, deadline: '23:00', bet: 20 },
      { icon: 'book', title: '期末复习局', duration: 14, deadline: '23:59', bet: 50 }
    ],
    selectedTemplate: -1,

    // 主题
    title: '',
    presetThemes: ['早起', '运动', '学习', '阅读', '健身', '背单词'],

    // 周期
    durations: [
      { value: 3, label: '3天挑战' },
      { value: 7, label: '7天挑战' },
      { value: 14, label: '14天挑战' },
      { value: 21, label: '21天挑战' },
      { value: 30, label: '30天挑战' }
    ],
    durationIndex: 1,

    // 截止时间
    deadlineTime: '08:00',

    // 押金
    coinPresets: [10, 20, 50, 100],
    betCoin: 10,
    coinBalance: 0,

    // 最大人数
    memberRange: [],
    memberIndex: 8, // 默认第9项 = 10人 (index 0 = 2人)

    // 满员自动开始
    autoStart: false,

    // 表单校验
    canSubmit: false,

    // 预览 emoji
    previewEmoji: 'fire'
  },

  onLoad: function () {
    this.setData({ themeClass: getApp().getThemeClass() })
    // 构建 2-20 的人数范围
    var memberRange = []
    for (var i = 2; i <= 20; i++) {
      memberRange.push(i)
    }
    this.setData({ memberRange: memberRange })

    var userInfo = app.globalData.userInfo
    if (userInfo) {
      this.setData({ coinBalance: userInfo.coin_balance || 0 })
    }

    this.updatePreviewEmoji()
  },

  // ========== 模板选择 ==========
  onTemplateTap: function (e) {
    var index = e.currentTarget.dataset.index
    var tpl = this.data.templates[index]
    var newSelected = this.data.selectedTemplate === index ? -1 : index

    if (newSelected === -1) {
      // 取消选中，不改动表单
      this.setData({ selectedTemplate: -1 })
      return
    }

    // 找到模板 duration 在 durations 中的 index
    var durationIndex = this.data.durations.findIndex(function (d) {
      return d.value === tpl.duration
    })
    if (durationIndex === -1) durationIndex = 1

    this.setData({
      selectedTemplate: newSelected,
      title: tpl.title,
      durationIndex: durationIndex,
      deadlineTime: tpl.deadline,
      betCoin: tpl.bet
    })

    this.updatePreviewEmoji()
    this.validateForm()
  },

  // ========== 表单输入 ==========
  onTitleInput: function (e) {
    this.setData({
      title: e.detail.value,
      selectedTemplate: -1
    }, () => {
      this.updatePreviewEmoji()
      this.validateForm()
    })
  },

  onPresetTap: function (e) {
    this.setData({
      title: e.currentTarget.dataset.value,
      selectedTemplate: -1
    }, () => {
      this.updatePreviewEmoji()
      this.validateForm()
    })
  },

  onDurationChange: function (e) {
    this.setData({
      durationIndex: Number(e.detail.value),
      selectedTemplate: -1
    }, this.validateForm)
  },

  onTimeChange: function (e) {
    this.setData({
      deadlineTime: e.detail.value,
      selectedTemplate: -1
    }, this.validateForm)
  },

  onCoinPresetTap: function (e) {
    this.setData({
      betCoin: e.currentTarget.dataset.value,
      selectedTemplate: -1
    }, this.validateForm)
  },

  onCoinInput: function (e) {
    this.setData({
      betCoin: Number(e.detail.value) || 0,
      selectedTemplate: -1
    }, this.validateForm)
  },

  // ========== 最大人数 ==========
  onMemberChange: function (e) {
    this.setData({ memberIndex: Number(e.detail.value) }, this.validateForm)
  },

  // ========== 满员自动开始 ==========
  onAutoStartChange: function (e) {
    this.setData({ autoStart: e.detail.value })
  },

  // ========== 预览 emoji ==========
  updatePreviewEmoji: function () {
    var title = this.data.title
    var emoji = THEME_EMOJI_MAP[title] || 'fire'
    this.setData({ previewEmoji: emoji })
  },

  // ========== 校验 ==========
  validateForm: function () {
    var title = this.data.title
    var betCoin = this.data.betCoin
    var coinBalance = this.data.coinBalance
    this.setData({
      canSubmit: title.trim().length > 0 && betCoin > 0 && betCoin <= coinBalance
    })
  },

  // ========== 提交 ==========
  onSubmit: async function () {
    var data = this.data
    var title = data.title
    var durations = data.durations
    var durationIndex = data.durationIndex
    var deadlineTime = data.deadlineTime
    var betCoin = data.betCoin
    var memberRange = data.memberRange
    var memberIndex = data.memberIndex
    var autoStart = data.autoStart

    if (betCoin > data.coinBalance) {
      wx.showToast({ title: '自律币不足，请先签到获取', icon: 'none' })
      return
    }

    try {
      var result = await cloud.callFunction('createRoom', {
        title: title,
        theme: title,
        duration: durations[durationIndex].value,
        deadline_time: deadlineTime,
        bet_coin: betCoin,
        max_members: memberRange[memberIndex],
        auto_start: autoStart
      }, { loadingText: '创建中...' })

      wx.showToast({ title: '创建成功！', icon: 'success' })

      setTimeout(function () {
        wx.redirectTo({ url: '/pages/room/room?id=' + result.roomId })
      }, 1000)
    } catch (err) {
      // 错误已在 cloud.js 中处理
    }
  }
})
