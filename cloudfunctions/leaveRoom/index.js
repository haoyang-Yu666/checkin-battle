const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { roomId } = event

  if (!roomId) return { code: -1, msg: '缺少房间ID' }

  try {
    const roomRes = await db.collection('rooms').doc(roomId).get()
    const room = roomRes.data

    if (!room) return { code: -1, msg: '房间不存在' }
    if (room.status !== 'preparing') return { code: -1, msg: '只有准备中的房间可以退出' }

    const memberIdx = room.members.findIndex(m => m.openid === OPENID)
    if (memberIdx === -1) return { code: -1, msg: '你不是该房间成员' }

    // 从成员列表移除
    const updateKey = `members.${memberIdx}`
    await db.collection('rooms').doc(roomId).update({
      data: {
        [updateKey]: db.command.remove(),
        prize_pool: db.command.inc(-room.bet_coin)
      }
    })

    // 退还押金
    await db.collection('users').where({ openid: OPENID }).update({
      data: { coin_balance: db.command.inc(room.bet_coin) }
    })

    // 记录流水
    await db.collection('coin_transactions').add({
      data: {
        user_id: OPENID,
        type: 'income',
        amount: room.bet_coin,
        reason: '退出准备中的房间，退还押金',
        room_id: roomId,
        createdAt: db.serverDate()
      }
    })

    return { code: 0, msg: '已退出房间，押金已退还' }
  } catch (err) {
    return { code: -1, msg: '退出失败: ' + err.message }
  }
}
