const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { roomId } = event

  try {
    const roomRes = await db.collection('rooms').doc(roomId).get()
    const room = roomRes.data

    if (room.status !== 'ongoing') return { code: -1, msg: '只有进行中的房间可以退出' }

    const memberIdx = room.members.findIndex(m => m.openid === OPENID)
    if (memberIdx === -1) return { code: -1, msg: '你不是该房间成员' }

    const member = room.members[memberIdx]
    if (member.status === 'eliminated') return { code: -1, msg: '你已被淘汰' }

    // 标记为淘汰
    const updateKey = `members.${memberIdx}.status`
    await db.collection('rooms').doc(roomId).update({
      data: {
        [updateKey]: 'eliminated',
        prize_pool: _.inc(room.bet_coin || 0)
      }
    })

    // 扣除押金（加到奖池已通过 prize_pool inc 实现）
    await db.collection('users').where({ openid: OPENID }).update({
      data: { coin_balance: _.inc(-(room.bet_coin || 0)) }
    })

    await db.collection('coin_transactions').add({
      data: {
        user_id: OPENID, type: 'expense',
        amount: room.bet_coin || 0,
        reason: '中途退出扣除押金',
        room_id: roomId, createdAt: db.serverDate()
      }
    })

    return { code: 0, msg: '已退出房间，押金已扣除' }
  } catch (err) {
    return { code: -1, msg: '退出失败: ' + err.message }
  }
}
