const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { recordId, reason, action } = event

  // 投票操作
  if (action === 'vote') {
    const { reportId, voteType } = event
    return await voteOnReport(OPENID, reportId, voteType)
  }

  // 查询房间内举报列表
  if (action === 'list') {
    const { roomId } = event
    const res = await db.collection('reports').where({ room_id: roomId, status: 'pending' })
      .orderBy('createdAt', 'desc').limit(20).get()
    return { code: 0, data: { reports: res.data } }
  }

  // 发起举报
  if (!recordId || !reason) {
    return { code: -1, msg: '请填写举报理由' }
  }

  try {
    const recordRes = await db.collection('records').doc(recordId).get()
    const record = recordRes.data

    const roomRes = await db.collection('rooms').doc(record.room_id).get()
    const room = roomRes.data

    const member = room.members.find(m => m.openid === OPENID)
    if (!member) return { code: -1, msg: '你不是该房间成员' }
    if (record.user_id === OPENID) return { code: -1, msg: '不能举报自己' }

    const existRes = await db.collection('reports').where({
      record_id: recordId, status: _.in(['pending', 'voting'])
    }).count()
    if (existRes.total > 0) return { code: -1, msg: '该记录已被举报' }

    const report = {
      record_id: recordId,
      room_id: record.room_id,
      reporter_id: OPENID,
      reported_user_id: record.user_id,
      reason,
      votes_for: [],
      votes_against: [],
      status: 'voting',
      createdAt: db.serverDate()
    }

    const addRes = await db.collection('reports').add({ data: report })

    // 举报者自动投赞成票
    await voteOnReport(OPENID, addRes._id, 'for')

    return { code: 0, msg: '举报已提交，等待成员投票' }
  } catch (err) {
    return { code: -1, msg: '举报失败: ' + err.message }
  }
}

async function voteOnReport(openid, reportId, voteType) {
  try {
    const reportRes = await db.collection('reports').doc(reportId).get()
    const report = reportRes.data

    if (report.status !== 'voting') return { code: -1, msg: '投票已结束' }

    const hasVoted = report.votes_for.includes(openid) || report.votes_against.includes(openid)
    if (hasVoted) return { code: -1, msg: '你已经投过票了' }

    const field = voteType === 'for' ? 'votes_for' : 'votes_against'
    await db.collection('reports').doc(reportId).update({
      data: { [field]: _.push(openid) }
    })

    // 重新读取判断是否超半数
    const updatedRes = await db.collection('reports').doc(reportId).get()
    const updated = updatedRes.data

    const roomRes = await db.collection('rooms').doc(updated.room_id).get()
    const totalMembers = roomRes.data.members.length
    const threshold = Math.ceil(totalMembers / 2)

    if (updated.votes_for.length >= threshold) {
      // 举报通过：该日打卡作废
      await db.collection('records').doc(updated.record_id).update({
        data: { reported_invalid: true }
      })
      await db.collection('reports').doc(reportId).update({
        data: { status: 'approved' }
      })
      // 奖励举报者
      await db.collection('users').where({ openid: updated.reporter_id }).update({
        data: { coin_balance: _.inc(5) }
      })
      return { code: 0, msg: '投票通过，打卡已作废', data: { result: 'approved' } }
    } else if (updated.votes_against.length >= threshold) {
      await db.collection('reports').doc(reportId).update({
        data: { status: 'rejected' }
      })
      return { code: 0, msg: '投票未通过', data: { result: 'rejected' } }
    }

    return { code: 0, msg: '投票成功' }
  } catch (err) {
    return { code: -1, msg: '投票失败: ' + err.message }
  }
}
