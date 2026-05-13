const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { page = 0, pageSize = 10 } = event

  try {
    // 查询用户参与的所有已结算房间
    const allRoomsRes = await db.collection('rooms').where({
      'members': db.command.elemMatch({ openid: OPENID })
    }).field({
      title: true, theme: true, status: true, duration: true,
      bet_coin: true, start_date: true, end_date: true,
      prize_pool: true, creator_id: true,
      members: true
    }).get()

    const finishedRooms = allRoomsRes.data.filter(r => r.status === 'finished')
    const ongoingRooms = allRoomsRes.data.filter(r => r.status === 'ongoing')

    // 统计数据
    const totalCheckinsRes = await db.collection('records').where({ user_id: OPENID }).count()
    const totalCheckins = totalCheckinsRes.total

    // 计算总胜场
    let totalWins = 0
    finishedRooms.forEach(room => {
      const member = room.members.find(m => m.openid === OPENID)
      if (member && member.status !== 'eliminated') totalWins++
    })

    // 获取用户数据
    const userRes = await db.collection('users').where({ openid: OPENID })
      .field({ streak_days: true, total_checkins: true, coin_balance: true, level: true, exp: true })
      .get()
    const user = userRes.data[0] || {}

    return {
      code: 0,
      data: {
        stats: {
          totalRooms: allRoomsRes.data.length,
          totalCheckins: totalCheckins,
          totalWins: totalWins,
          streakDays: user.streak_days || 0,
          coinBalance: user.coin_balance || 0,
          level: user.level || 1,
          exp: user.exp || 0
        },
        finishedRooms: finishedRooms.map(r => {
          const member = r.members.find(m => m.openid === OPENID)
          return {
            _id: r._id, title: r.title, theme: r.theme,
            duration: r.duration, bet_coin: r.bet_coin,
            start_date: r.start_date, end_date: r.end_date,
            prize_pool: r.prize_pool,
            survived: member && member.status !== 'eliminated'
          }
        }),
        ongoingRooms: ongoingRooms.map(r => ({
          _id: r._id, title: r.title, theme: r.theme,
          duration: r.duration, bet_coin: r.bet_coin,
          start_date: r.start_date, end_date: r.end_date,
          status: r.status
        }))
      }
    }
  } catch (err) {
    return { code: -1, msg: '获取历史失败: ' + err.message }
  }
}
