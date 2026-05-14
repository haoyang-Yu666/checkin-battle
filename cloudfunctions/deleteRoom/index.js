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
    if (room.creator_id !== OPENID) return { code: -1, msg: '只有创建者可以解散房间' }
    if (room.status !== 'preparing') return { code: -1, msg: '只有准备中的房间可以解散' }

    // 退还所有成员的押金
    const refundTasks = room.members.map(member => {
      return db.collection('users').where({ openid: member.openid }).update({
        data: { coin_balance: db.command.inc(room.bet_coin) }
      })
    })
    await Promise.all(refundTasks)

    // 记录退款流水
    const transactionTasks = room.members.map(member => {
      return db.collection('coin_transactions').add({
        data: {
          user_id: member.openid,
          type: 'income',
          amount: room.bet_coin,
          reason: '房间解散，退还押金',
          room_id: roomId,
          createdAt: db.serverDate()
        }
      })
    })
    await Promise.all(transactionTasks)

    // 删除房间
    await db.collection('rooms').doc(roomId).remove()

    return { code: 0, msg: '房间已解散，押金已退还' }
  } catch (err) {
    return { code: -1, msg: '解散失败: ' + err.message }
  }
}
