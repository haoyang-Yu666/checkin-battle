const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { roomId, action } = event

  if (action === 'vote') {
    const { vote } = event
    return await voteRenewal(OPENID, roomId, vote)
  }

  // 发起续期
  try {
    const roomRes = await db.collection('rooms').doc(roomId).get()
    const room = roomRes.data

    if (room.status !== 'finished') return { code: -1, msg: '只有已结束的房间可以续期' }
    if (room.creator_id !== OPENID) return { code: -1, msg: '只有发起人可以发起续期' }
    if (room.renewalStatus === 'voting') return { code: -1, msg: '续期投票正在进行中' }

    const survivors = room.members.filter(m => m.status !== 'eliminated')

    await db.collection('rooms').doc(roomId).update({
      data: {
        renewalStatus: 'voting',
        renewalVotesFor: [OPENID],
        renewalVotesAgainst: [],
        renewalCreatedAt: db.serverDate()
      }
    })

    return { code: 0, msg: '续期投票已发起', data: { survivorCount: survivors.length } }
  } catch (err) {
    return { code: -1, msg: '续期失败: ' + err.message }
  }
}

async function voteRenewal(openid, roomId, vote) {
  try {
    const roomRes = await db.collection('rooms').doc(roomId).get()
    const room = roomRes.data

    if (room.renewalStatus !== 'voting') return { code: -1, msg: '没有进行中的续期投票' }

    const member = room.members.find(m => m.openid === openid)
    if (!member || member.status === 'eliminated') return { code: -1, msg: '只有幸存成员可以投票' }

    const hasVoted = (room.renewalVotesFor || []).includes(openid) ||
                     (room.renewalVotesAgainst || []).includes(openid)
    if (hasVoted) return { code: -1, msg: '你已经投过票了' }

    const field = vote === 'for' ? 'renewalVotesFor' : 'renewalVotesAgainst'
    await db.collection('rooms').doc(roomId).update({
      data: { [field]: _.push(openid) }
    })

    const updatedRes = await db.collection('rooms').doc(roomId).get()
    const updated = updatedRes.data
    const survivors = updated.members.filter(m => m.status !== 'eliminated')
    const threshold = Math.ceil(survivors.length / 2)
    const votesFor = (updated.renewalVotesFor || []).length
    const votesAgainst = (updated.renewalVotesAgainst || []).length

    if (votesFor >= threshold) {
      // 续期通过：创建新周期
      const startDate = new Date()
      const endDate = new Date(startDate)
      endDate.setDate(endDate.getDate() + updated.duration)

      const startDateStr = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}-${String(startDate.getDate()).padStart(2, '0')}`
      const endDateStr = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}-${String(endDate.getDate()).padStart(2, '0')}`

      const newMembers = survivors.map(m => ({
        ...m,
        status: 'active'
      }))

      const prizePool = newMembers.length * (updated.bet_coin || 0)

      const newRoom = {
        title: updated.title,
        theme: updated.theme || updated.title,
        creator_id: updated.creator_id,
        members: newMembers,
        max_members: updated.max_members,
        bet_coin: updated.bet_coin,
        duration: updated.duration,
        checkin_deadline: updated.checkin_deadline,
        prize_pool: prizePool,
        status: 'ongoing',
        start_date: startDateStr,
        end_date: endDateStr,
        totalDays: updated.duration,
        parent_room_id: roomId,
        createdAt: db.serverDate()
      }

      const addRes = await db.collection('rooms').add({ data: newRoom })

      await db.collection('rooms').doc(roomId).update({
        data: { renewalStatus: 'approved', renewed_room_id: addRes._id }
      })

      return { code: 0, msg: '续期通过，新周期已开始！', data: { newRoomId: addRes._id } }
    } else if (votesAgainst >= threshold) {
      await db.collection('rooms').doc(roomId).update({
        data: { renewalStatus: 'rejected' }
      })
      return { code: 0, msg: '续期未通过', data: { result: 'rejected' } }
    }

    return { code: 0, msg: '投票成功' }
  } catch (err) {
    return { code: -1, msg: '投票失败: ' + err.message }
  }
}
