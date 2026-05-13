const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const PAGE_SIZE = 20

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { roomId, page = 0, pageSize = PAGE_SIZE } = event

  if (!roomId) {
    return { code: -1, msg: '缺少房间ID' }
  }

  try {
    // 获取房间
    const roomRes = await db.collection('rooms').doc(roomId).get()
    const room = roomRes.data

    if (!room) {
      return { code: -1, msg: '房间不存在' }
    }

    // 获取打卡记录（分页）
    const skip = page * pageSize
    const recordsRes = await db.collection('records')
      .where({ room_id: roomId })
      .orderBy('createdAt', 'desc')
      .skip(skip)
      .limit(pageSize)
      .get()

    // 为每条记录附加 like_count 和 comment_count
    const records = []
    for (const record of recordsRes.data) {
      // 兼容旧数据：image_url → image_urls
      if (record.image_url && !record.image_urls) {
        record.image_urls = [record.image_url]
      }

      const likeCountRes = await db.collection('likes')
        .where({ record_id: record._id })
        .count()
      const commentCountRes = await db.collection('comments')
        .where({ record_id: record._id })
        .count()

      record.like_count = likeCountRes.total
      record.comment_count = commentCountRes.total
      records.push(record)
    }

    // 检查当前用户对哪些记录点过赞
    let likedRecordIds = []
    if (records.length > 0) {
      const recordIds = records.map(r => r._id)
      const likesRes = await db.collection('likes')
        .where({
          record_id: _.in(recordIds),
          user_id: OPENID
        })
        .get()
      likedRecordIds = likesRes.data.map(l => l.record_id)
    }

    // 检查今日打卡状态
    const today = new Date()
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

    const todayCheckRes = await db.collection('records').where({
      room_id: roomId,
      user_id: OPENID,
      date: todayStr
    }).count()

    const todayChecked = todayCheckRes.total > 0

    // 计算状态
    const activeMembers = room.members.filter(m => m.status === 'active')
    let daysLeft = 0
    if (room.status === 'ongoing' && room.end_date) {
      const todayDate = new Date()
      todayDate.setHours(0, 0, 0, 0)
      const endDate = new Date(room.end_date)
      endDate.setHours(0, 0, 0, 0)
      daysLeft = Math.max(0, Math.ceil((endDate - todayDate) / (1000 * 60 * 60 * 24)))
    }

    return {
      code: 0,
      data: {
        room,
        records,
        todayChecked,
        likedRecordIds,
        activeCount: activeMembers.length,
        daysLeft
      }
    }
  } catch (err) {
    return { code: -1, msg: '加载失败: ' + err.message }
  }
}
