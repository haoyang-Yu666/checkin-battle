const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { title, theme, duration, deadline_time, bet_coin } = event

  // 参数校验
  if (!title || !duration || !deadline_time || !bet_coin) {
    return { code: -1, msg: '请填写完整信息' }
  }

  if (bet_coin <= 0) {
    return { code: -1, msg: '押金必须大于0' }
  }

  if (![3, 7, 14, 21, 30].includes(duration)) {
    return { code: -1, msg: '天数参数无效' }
  }

  try {
    // 检查用户余额
    const userRes = await db.collection('users').where({ openid: OPENID }).get()
    if (userRes.data.length === 0) {
      return { code: -1, msg: '用户不存在，请先登录' }
    }

    const user = userRes.data[0]
    if (user.coin_balance < bet_coin) {
      return { code: -1, msg: `自律币不足，当前余额 ${user.coin_balance}，需要 ${bet_coin}` }
    }

    // 扣除押金
    await db.collection('users').doc(user._id).update({
      data: { coin_balance: db.command.inc(-bet_coin) }
    })

    // 记录流水
    await db.collection('coin_transactions').add({
      data: {
        user_id: OPENID,
        type: 'expense',
        amount: bet_coin,
        reason: '创建打卡局押金',
        room_id: null,
        createdAt: db.serverDate()
      }
    })

    // 创建房间，创建者自动加入
    const room = {
      creator_id: OPENID,
      title,
      theme: theme || title,
      duration,
      deadline_time,
      bet_coin,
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
      auto_start_count: 0,
      createdAt: db.serverDate()
    }

    const roomRes = await db.collection('rooms').add({ data: room })

    // 更新流水中的 room_id
    await db.collection('coin_transactions').where({
      user_id: OPENID,
      reason: '创建打卡局押金',
      room_id: null
    }).orderBy('createdAt', 'desc').limit(1).update({
      data: { room_id: roomRes._id }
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
