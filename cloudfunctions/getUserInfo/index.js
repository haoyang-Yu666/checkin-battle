const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { action } = event

  try {
    if (action === 'profile') {
      const userRes = await db.collection('users').where({ openid: OPENID }).get()
      if (userRes.data.length === 0) return { code: -1, msg: '用户不存在' }

      const user = userRes.data[0]
      const transRes = await db.collection('coin_transactions')
        .where({ user_id: OPENID })
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get()

      return {
        code: 0,
        data: { userInfo: user, transactions: transRes.data }
      }
    }

    if (action === 'updateProfile') {
      const { nickname, avatarUrl } = event
      await db.collection('users').where({ openid: OPENID }).update({
        data: { nickname, avatarUrl }
      })
      return { code: 0, msg: '更新成功' }
    }

    if (action === 'achievements') {
      const achRes = await db.collection('achievements')
        .where({ user_id: OPENID })
        .orderBy('earnedAt', 'desc')
        .get()

      return {
        code: 0,
        data: { achievements: achRes.data }
      }
    }

    if (action === 'calendar') {
      const year = event.year || new Date().getFullYear()
      const startDate = `${year}-01-01`
      const endDate = `${year}-12-31`

      const recordsRes = await db.collection('records')
        .where({
          user_id: OPENID,
          date: _.gte(startDate).and(_.lte(endDate))
        })
        .field({ date: true })
        .get()

      // 构建打卡日期集合
      const checkedDates = new Set(recordsRes.data.map(r => r.date))

      // 构建月度日历数据
      const today = new Date()
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
      const calendarData = []

      for (let month = 1; month <= 12; month++) {
        const daysInMonth = new Date(year, month, 0).getDate()
        const cells = []

        for (let day = 1; day <= daysInMonth; day++) {
          const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
          cells.push({
            day,
            checked: checkedDates.has(dateStr),
            today: dateStr === todayStr
          })
        }

        calendarData.push({ month, cells })
      }

      return {
        code: 0,
        data: { calendar: calendarData, year }
      }
    }

    // action === 'home' (默认)
    const userRes = await db.collection('users').where({ openid: OPENID }).get()
    if (userRes.data.length === 0) return { code: -1, msg: '用户不存在' }

    const user = userRes.data[0]

    const roomsRes = await db.collection('rooms')
      .where({ 'members.openid': OPENID })
      .orderBy('createdAt', 'desc')
      .limit(20)
      .get()

    return {
      code: 0,
      data: { userInfo: user, rooms: roomsRes.data }
    }
  } catch (err) {
    return { code: -1, msg: '获取信息失败: ' + err.message }
  }
}
