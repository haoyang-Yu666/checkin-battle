const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

// 定时触发器：每30分钟执行一次
// 在 config.json 中配置 cron 表达式
exports.main = async (event, context) => {
  const now = new Date()
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

  try {
    // 查询所有进行中的房间
    const MAX_LIMIT = 100
    const allRooms = []

    let query = {
      status: 'ongoing',
      end_date: _.gte(todayStr)
    }

    const countRes = await db.collection('rooms').where(query).count()
    const total = countRes.total
    const batchTimes = Math.ceil(total / MAX_LIMIT)

    for (let i = 0; i < batchTimes; i++) {
      const res = await db.collection('rooms').where(query)
        .skip(i * MAX_LIMIT)
        .limit(MAX_LIMIT)
        .get()
      allRooms.push(...res.data)
    }

    let eliminatedCount = 0

    for (const room of allRooms) {
      // 检查是否已过截止时间
      if (nowTime < room.deadline_time) {
        continue
      }

      // 检查今天是否在有效期内
      if (todayStr < room.start_date || todayStr > room.end_date) {
        continue
      }

      // 获取今日打卡记录
      const recordsRes = await db.collection('records').where({
        room_id: room._id,
        date: todayStr
      }).get()

      const checkedOpenIds = new Set(recordsRes.data.map(r => r.user_id))

      // 找出未打卡的 active 成员
      const updates = []
      for (const member of room.members) {
        if (member.status === 'active' && !checkedOpenIds.has(member.openid)) {
          updates.push({
            openid: member.openid,
            update: {
              'members.$.status': 'eliminated',
              'members.$.eliminated_date': todayStr
            }
          })
        }
      }

      // 逐个更新成员状态
      for (const u of updates) {
        await db.collection('rooms').where({
          _id: room._id,
          'members.openid': u.openid
        }).update({
          data: u.update
        })
        eliminatedCount++
      }
    }

    return {
      code: 0,
      msg: `判定完成，共淘汰 ${eliminatedCount} 人`,
      data: { checkedRooms: allRooms.length, eliminatedCount }
    }
  } catch (err) {
    return { code: -1, msg: '判定失败: ' + err.message }
  }
}
