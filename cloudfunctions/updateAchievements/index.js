const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const BADGES = [
  { key: 'early_bird', name: '早起鸟', icon: '🌅', check: async (ctx) => {
    // 连续7天8点前打卡
    const res = await db.collection('records').where({
      user_id: ctx.openid,
      createdAt: _.gte(ctx.sevenDaysAgo)
    }).orderBy('date', 'desc').limit(7).get()
    if (res.data.length < 7) return false
    // 检查是否连续且都在8点前
    let consecutive = 1
    for (let i = 1; i < res.data.length; i++) {
      const prev = new Date(res.data[i - 1].date)
      const curr = new Date(res.data[i].date)
      const diff = (prev - curr) / (1000 * 60 * 60 * 24)
      if (Math.abs(diff - 1) < 0.5) {
        consecutive++
      } else {
        break
      }
    }
    return consecutive >= 7
  }},
  { key: 'ironman', name: '铁人', icon: '💪', check: async (ctx) => {
    return ctx.user.total_checkins >= 30
  }},
  { key: 'champion', name: '常胜将军', icon: '🏆', check: async (ctx) => {
    // 连续5次对赌全部幸存
    const roomsRes = await db.collection('rooms')
      .where({ 'members.openid': ctx.openid, status: 'finished' })
      .orderBy('createdAt', 'desc').limit(5).get()
    if (roomsRes.data.length < 5) return false
    return roomsRes.data.every(room => {
      const member = room.members.find(m => m.openid === ctx.openid)
      return member && member.status === 'active'
    })
  }},
  { key: 'big_winner', name: '大赢家', icon: '💰', check: async (ctx) => {
    const transRes = await db.collection('coin_transactions').where({
      user_id: ctx.openid,
      reason: db.RegExp({ regexp: '结算分红' }),
      amount: _.gte(100)
    }).limit(1).get()
    return transRes.data.length > 0
  }},
  { key: 'streak_21', name: '连胜达人', icon: '🔥', check: async (ctx) => {
    // 连续21天打卡
    const res = await db.collection('records').where({ user_id: ctx.openid })
      .orderBy('date', 'desc').limit(21).get()
    if (res.data.length < 21) return false
    let consecutive = 1
    for (let i = 1; i < res.data.length; i++) {
      const prev = new Date(res.data[i - 1].date)
      const curr = new Date(res.data[i].date)
      const diff = (prev - curr) / (1000 * 60 * 60 * 24)
      if (Math.abs(diff - 1) < 0.5) {
        consecutive++
      } else {
        break
      }
    }
    return consecutive >= 21
  }},
  { key: 'social_star', name: '社交达人', icon: '👥', check: async (ctx) => {
    // 创建的房间中，非创建者的成员总数 >= 10
    const roomsRes = await db.collection('rooms').where({ creator_id: ctx.openid }).get()
    let totalInvited = 0
    roomsRes.data.forEach(room => {
      totalInvited += room.members.filter(m => m.openid !== ctx.openid).length
    })
    return totalInvited >= 10
  }},
  { key: 'scholar', name: '学霸', icon: '📖', check: async (ctx) => {
    // 完成3次学习相关主题（学习、阅读、复习）
    const roomsRes = await db.collection('rooms').where({
      'members.openid': ctx.openid,
      status: 'finished',
      theme: db.RegExp({ regexp: '学习|阅读|复习|背单词' })
    }).get()
    return roomsRes.data.length >= 3
  }}
]

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { trigger } = event

  try {
    const userRes = await db.collection('users').where({ openid: OPENID }).get()
    if (userRes.data.length === 0) {
      return { code: -1, msg: '用户不存在' }
    }
    const user = userRes.data[0]

    // 获取已获得的徽章
    const earnedRes = await db.collection('achievements').where({ user_id: OPENID }).get()
    const earnedKeys = new Set(earnedRes.data.map(a => a.badge_key))

    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    const ctx = { openid: OPENID, user, sevenDaysAgo }

    const newBadges = []

    for (const badge of BADGES) {
      if (earnedKeys.has(badge.key)) continue
      try {
        const earned = await badge.check(ctx)
        if (earned) {
          const doc = {
            user_id: OPENID,
            badge_key: badge.key,
            badge_name: badge.name,
            badge_icon: badge.icon,
            earnedAt: db.serverDate()
          }
          await db.collection('achievements').add({ data: doc })
          newBadges.push(doc)
          // 获得徽章 +30 经验
          await db.collection('users').where({ openid: OPENID }).update({
            data: { exp: _.inc(30) }
          })
        }
      } catch (e) {
        console.error(`检查徽章 ${badge.key} 失败:`, e)
      }
    }

    // 更新等级
    const LEVELS = [
      { level: 1, exp: 0 }, { level: 2, exp: 100 },
      { level: 3, exp: 300 }, { level: 4, exp: 600 },
      { level: 5, exp: 1000 }, { level: 6, exp: 1500 },
      { level: 7, exp: 2500 }
    ]
    const updatedUserRes = await db.collection('users').where({ openid: OPENID }).get()
    const updatedUser = updatedUserRes.data[0]
    const currentExp = updatedUser.exp || 0
    let newLevel = 1
    for (let i = LEVELS.length - 1; i >= 0; i--) {
      if (currentExp >= LEVELS[i].exp) {
        newLevel = LEVELS[i].level
        break
      }
    }
    if (newLevel !== (updatedUser.level || 1)) {
      await db.collection('users').where({ openid: OPENID }).update({
        data: { level: newLevel }
      })
    }

    return {
      code: 0,
      data: { newBadges, totalEarned: earnedKeys.size + newBadges.length }
    }
  } catch (err) {
    return { code: -1, msg: '检查成就失败: ' + err.message }
  }
}
