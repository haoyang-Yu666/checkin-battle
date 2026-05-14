const app = getApp()
const cloud = require('../../utils/cloud.js')

const LEVELS = [
  { level: 1, name: '新手', exp: 0 },
  { level: 2, name: '入门', exp: 100 },
  { level: 3, name: '熟手', exp: 300 },
  { level: 4, name: '达人', exp: 600 },
  { level: 5, name: '专家', exp: 1000 },
  { level: 6, name: '大师', exp: 1500 },
  { level: 7, name: '传说', exp: 2500 }
]

const ALL_BADGES = [
  { key: 'early_bird', name: '早起鸟', icon: '🌅', desc: '连续7天8点前打卡' },
  { key: 'ironman', name: '铁人', icon: '💪', desc: '累计完成30天打卡' },
  { key: 'champion', name: '常胜将军', icon: '🏆', desc: '连续5次对赌全部幸存' },
  { key: 'big_winner', name: '大赢家', icon: '💰', desc: '单次结算获得100+自律币' },
  { key: 'streak_21', name: '连胜达人', icon: '🔥', desc: '连续21天打卡不断' },
  { key: 'social_star', name: '社交达人', icon: '👥', desc: '累计邀请10人参与' },
  { key: 'scholar', name: '学霸', icon: '📖', desc: '完成3次学习主题打卡' }
]

function getLevelInfo(level, exp) {
  level = level || 1
  exp = exp || 0
  const current = LEVELS.find(l => l.level === level) || LEVELS[0]
  const next = LEVELS.find(l => l.level === level + 1)
  const nextLevelExp = next ? next.exp : current.exp
  const prevExp = current.exp
  const percent = next ? Math.min(100, ((exp - prevExp) / (next.exp - prevExp)) * 100) : 100
  return { name: current.name, nextLevelExp, expPercent: percent }
}

Page({
  data: {
    userInfo: {},
    transactions: [],
    filteredTransactions: [],
    filterType: 'all',
    achievements: [],
    allBadges: ALL_BADGES.map(b => ({ ...b, earned: false })),
    totalBadges: ALL_BADGES.length,
    calendarData: [],
    calendarYear: new Date().getFullYear(),
    // 等级
    levelName: '新手',
    nextLevelExp: 100,
    expPercent: 0,
    // 编辑弹窗
    showEditModal: false,
    editNickname: '',
    editAvatarUrl: '',
    editAvatarFile: ''
  },

  onShow: function () {
    this.setData({ themeClass: app.getThemeClass() })
    this.loadProfile()
    this.loadAchievements()
    this.loadCalendar()
  },

  onToggleTheme: function () {
    const current = wx.getStorageSync('theme') || ''
    const next = current === 'dark' ? 'light' : 'dark'
    wx.setStorageSync('theme', next)
    this.setData({ themeClass: app.getThemeClass() })
  },

  loadProfile: async function () {
    try {
      const data = await cloud.callFunction('getUserInfo', { action: 'profile' })
      const transactions = data.transactions.map(t => {
        if (t.createdAt) {
          const d = new Date(t.createdAt)
          t.createdAt = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
        }
        return t
      })
      this.setData({
        userInfo: data.userInfo,
        transactions,
        filteredTransactions: transactions
      })

      // 更新等级信息
      const levelInfo = getLevelInfo(data.userInfo.level, data.userInfo.exp)
      this.setData({
        levelName: levelInfo.name,
        nextLevelExp: levelInfo.nextLevelExp,
        expPercent: levelInfo.expPercent
      })
    } catch (err) {
      console.error('加载个人信息失败', err)
    }
  },

  loadAchievements: async function () {
    try {
      const data = await cloud.callFunction('getUserInfo', { action: 'achievements' }, { showLoading: false })
      const earnedKeys = new Set((data.achievements || []).map(a => a.badge_key))
      const allBadges = ALL_BADGES.map(b => ({
        ...b,
        earned: earnedKeys.has(b.key)
      }))
      this.setData({
        achievements: data.achievements || [],
        allBadges
      })
    } catch (err) {
      console.error('加载成就失败', err)
    }
  },

  loadCalendar: async function () {
    try {
      const data = await cloud.callFunction('getUserInfo', { action: 'calendar' }, { showLoading: false })
      this.setData({
        calendarData: data.calendar || [],
        calendarYear: data.year || new Date().getFullYear()
      })
    } catch (err) {
      console.error('加载日历失败', err)
    }
  },

  onFilterTap: function (e) {
    const type = e.currentTarget.dataset.type
    const { transactions } = this.data
    const filtered = type === 'all' ? transactions : transactions.filter(t => t.type === type)
    this.setData({ filterType: type, filteredTransactions: filtered })
  },

  // 编辑资料
  onEditProfile: function () {
    this.setData({
      showEditModal: true,
      editNickname: this.data.userInfo.nickname || '',
      editAvatarUrl: this.data.userInfo.avatarUrl || '',
      editAvatarFile: ''
    })
  },

  onCloseEdit: function () {
    this.setData({ showEditModal: false })
  },

  onNicknameInput: function (e) {
    this.setData({ editNickname: e.detail.value })
  },

  onChooseAvatar: function () {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        this.setData({
          editAvatarUrl: res.tempFiles[0].tempFilePath,
          editAvatarFile: res.tempFiles[0].tempFilePath
        })
      }
    })
  },

  onSaveProfile: async function () {
    const { editNickname, editAvatarFile } = this.data
    if (!editNickname.trim()) {
      wx.showToast({ title: '请输入昵称', icon: 'none' })
      return
    }

    try {
      let avatarUrl = this.data.userInfo.avatarUrl

      if (editAvatarFile) {
        const openid = app.globalData.openid || 'u'
        const cloudPath = `avatars/${openid}_${Date.now()}.jpg`
        const uploadRes = await wx.cloud.uploadFile({
          cloudPath,
          filePath: editAvatarFile
        })
        avatarUrl = uploadRes.fileID
      }

      await cloud.callFunction('getUserInfo', {
        action: 'updateProfile',
        nickname: editNickname.trim(),
        avatarUrl
      }, { loadingText: '保存中...' })

      wx.showToast({ title: '保存成功', icon: 'success' })
      this.setData({ showEditModal: false })
      this.loadProfile()
    } catch (err) {
      // 错误已处理
    }
  },

  onViewHistory: function () {
    wx.navigateTo({ url: '/pages/history/history' })
  },

  onViewRank: function () {
    wx.switchTab({ url: '/pages/rank/rank' })
  },

  // ========== 退出登录（重置资料，用于测试或重新设置） ==========

  onLogout: function () {
    wx.showModal({
      title: '确认退出',
      content: '退出后将清除你的头像和昵称，需要重新设置',
      confirmColor: '#EE5A24',
      success: async (res) => {
        if (res.confirm) {
          try {
            await cloud.callFunction('getUserInfo', {
              action: 'updateProfile',
              nickname: '新用户',
              avatarUrl: ''
            }, { showLoading: false })
          } catch (err) {}
          wx.clearStorageSync()
          app.globalData.userInfo = null
          app.globalData.openid = null
          wx.redirectTo({ url: '/pages/guide/guide' })
        }
      }
    })
  }
})
