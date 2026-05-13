const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { title, theme, duration, deadline_time, bet_coin, max_members, auto_start } = event

  if (!title || !duration || !deadline_time || !bet_coin) {
    return { code: -1, msg: '请填写完整信息' }
  }

  if (bet_coin <= 0) return { code: -1, msg: '押金必须大于0' }
  if (![3, 7, 14, 21, 30].includes(duration)) return { code: -1, msg: '天数参数无效' }

  const maxMembers = max_members || 20
  if (maxMembers < 2 || maxMembers > 20) return { code: -1, msg: '人数范围为2-20' }

  try {
    const userRes = await db.collection('users').where({ openid: OPENID }).get()
    if (userRes.data.length === 0) return { code: -1, msg: '用户不存在，请先登录' }

    const user = userRes.data[0]
    if (user.coin_balance < bet_coin) {
      return { code: -1, msg: `自律币不足，当前余额 ${user.coin_balance}，需要 ${bet_coin}` }
    }

    await db.collection('users').doc(user._id).update({
      data: { coin_balance: db.command.inc(-bet_coin) }
    })

    const room = {
      creator_id: OPENID,
      title,
      theme: theme || title,
      duration,
      deadline_time,
      bet_coin,
      max_members: maxMembers,
      status: 'preparing',
      start_date: '',
      end_date: '',
      members: [{
        openid: OPENID,
        nickname: user.nickname,
        avatarUrl: user.avatarUrl,
        status: 'active',
        eliminated_date: null
      }],
      prize_pool: bet_coin,
      auto_start_count: auto_start ? maxMembers : 0,
      createdAt: db.serverDate()
    }

    const roomRes = await db.collection('rooms').add({ data: room })

    await db.collection('coin_transactions').add({
      data: {
        user_id: OPENID,
        type: 'expense',
        amount: bet_coin,
        reason: '创建打卡局押金',
        room_id: roomRes._id,
        createdAt: db.serverDate()
      }
    })

    return {
      code: 0,
      msg: '创建成功',
      data: { roomId: roomRes._id }
    }
  } catch (err) {
    return { code: -1, msg: '创建失败: ' + err.message }
  }
}
