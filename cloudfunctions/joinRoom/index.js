const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { roomId } = event

  if (!roomId) {
    return { code: -1, msg: '缺少房间ID' }
  }

  try {
    // 获取房间信息
    const roomRes = await db.collection('rooms').doc(roomId).get()
    const room = roomRes.data

    if (!room) {
      return { code: -1, msg: '房间不存在' }
    }

    if (room.status !== 'preparing') {
      return { code: -1, msg: '房间已开始或已结束' }
    }

    // 检查是否已加入
    const existing = room.members.find(m => m.openid === OPENID)
    if (existing) {
      return { code: -1, msg: '你已经在这个房间里了' }
    }

    // 检查用户余额
    const userRes = await db.collection('users').where({ openid: OPENID }).get()
    if (userRes.data.length === 0) {
      return { code: -1, msg: '用户不存在，请先登录' }
    }

    const user = userRes.data[0]
    if (user.coin_balance < room.bet_coin) {
      return { code: -1, msg: `自律币不足，当前余额 ${user.coin_balance}，需要 ${room.bet_coin}` }
    }

    // 扣除押金
    await db.collection('users').doc(user._id).update({
      data: { coin_balance: db.command.inc(-room.bet_coin) }
    })

    // 记录流水
    await db.collection('coin_transactions').add({
      data: {
        user_id: OPENID,
        type: 'expense',
        amount: room.bet_coin,
        reason: '加入打卡局押金',
        room_id: roomId,
        createdAt: db.serverDate()
      }
    })

    // 加入房间
    const newMember = {
      openid: OPENID,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
      status: 'active',
      eliminated_date: null
    }

    await db.collection('rooms').doc(roomId).update({
      data: {
        members: db.command.push(newMember),
        prize_pool: db.command.inc(room.bet_coin)
      }
    })

    // 检查是否满员自动开始
    let autoStarted = false
    if (room.auto_start_count > 0) {
      const updatedRoomRes = await db.collection('rooms').doc(roomId).get()
      if (updatedRoomRes.data.members.length >= room.auto_start_count) {
        await startRoomInternal(roomId, room.duration)
        autoStarted = true
      }
    }

    return {
      code: 0,
      msg: autoStarted ? '加入成功，人数已满，对赌自动开始！' : '加入成功',
      data: { roomId, autoStarted }
    }
  } catch (err) {
    return { code: -1, msg: '加入失败: ' + err.message }
  }
}

// 内部方法：开始房间
async function startRoomInternal(roomId, duration) {
  const today = new Date()
  const endDate = new Date(today)
  endDate.setDate(endDate.getDate() + duration - 1)

  const formatDate = (d) => {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  await db.collection('rooms').doc(roomId).update({
    data: {
      status: 'ongoing',
      start_date: formatDate(today),
      end_date: formatDate(endDate)
    }
  })
}
