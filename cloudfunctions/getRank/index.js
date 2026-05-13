const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { type = 'total', page = 0, pageSize = 20 } = event
  const skip = page * pageSize

  try {
    let orderByField, orderByDir = 'desc'

    switch (type) {
      case 'streak':
        orderByField = 'streak_days'
        break
      case 'coins':
        orderByField = 'coin_balance'
        break
      case 'weekly':
        return await getWeeklyRank(pageSize, skip)
      default:
        orderByField = 'total_checkins'
    }

    const countRes = await db.collection('users').count()
    const total = countRes.total

    const res = await db.collection('users')
      .orderBy(orderByField, orderByDir)
      .skip(skip)
      .limit(pageSize)
      .field({
        openid: true,
        nickname: true,
        avatarUrl: true,
        total_checkins: true,
        streak_days: true,
        coin_balance: true,
        level: true
      })
      .get()

    const list = res.data.map((item, idx) => ({
      ...item,
      rank: skip + idx + 1
    }))

    // 当前用户排名
    const { OPENID } = cloud.getWXContext()
    let myRank = null
    if (page === 0) {
      const allUsers = await db.collection('users')
        .orderBy(orderByField, orderByDir)
        .field({ openid: true })
        .get()
      const idx = allUsers.data.findIndex(u => u.openid === OPENID)
      if (idx >= 0) myRank = idx + 1
    }

    return {
      code: 0,
      data: { list, total, myRank, type }
    }
  } catch (err) {
    return { code: -1, msg: '获取排行榜失败: ' + err.message }
  }
}

async function getWeeklyRank(pageSize, skip) {
  const now = new Date()
  const dayOfWeek = now.getDay() || 7
  const monday = new Date(now)
  monday.setDate(now.getDate() - dayOfWeek + 1)
  monday.setHours(0, 0, 0, 0)
  const weekStart = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`

  const res = await db.collection('records')
    .where({ date: _.gte(weekStart) })
    .field({ user_id: true })
    .get()

  const countMap = {}
  res.data.forEach(r => {
    countMap[r.user_id] = (countMap[r.user_id] || 0) + 1
  })

  const sorted = Object.entries(countMap)
    .map(([userId, count]) => ({ userId, count }))
    .sort((a, b) => b.count - a.count)

  const list = sorted.slice(skip, skip + pageSize)
  if (list.length > 0) {
    const userIds = list.map(i => i.userId)
    const userRes = await db.collection('users').where({ openid: _.in(userIds) })
      .field({ openid: true, nickname: true, avatarUrl: true, level: true })
      .get()
    const userMap = {}
    userRes.data.forEach(u => { userMap[u.openid] = u })

    list.forEach((item, idx) => {
      const user = userMap[item.userId] || {}
      item.nickname = user.nickname || '未知用户'
      item.avatarUrl = user.avatarUrl || ''
      item.level = user.level || 1
      item.rank = skip + idx + 1
    })
  }

  return {
    code: 0,
    data: { list, total: sorted.length, type: 'weekly' }
  }
}
