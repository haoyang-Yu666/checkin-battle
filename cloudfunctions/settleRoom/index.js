const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

// 定时触发器：每天凌晨 1:00 执行
exports.main = async (event, context) => {
  const now = new Date()
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  try {
    // 查询所有已到期但未结算的房间
    const MAX_LIMIT = 100
    const allRooms = []

    const countRes = await db.collection('rooms').where({
      status: 'ongoing',
      end_date: _.lt(todayStr)
    }).count()

    const total = countRes.total
    const batchTimes = Math.ceil(total / MAX_LIMIT)

    for (let i = 0; i < batchTimes; i++) {
      const res = await db.collection('rooms').where({
        status: 'ongoing',
        end_date: _.lt(todayStr)
      }).skip(i * MAX_LIMIT).limit(MAX_LIMIT).get()
      allRooms.push(...res.data)
    }

    let settledCount = 0

    for (const room of allRooms) {
      const activeMembers = room.members.filter(m => m.status === 'active')
      const eliminatedMembers = room.members.filter(m => m.status === 'eliminated')
      const totalPool = room.prize_pool

      if (activeMembers.length > 0) {
        // 有幸存者：平分奖池
        const sharePerPerson = Math.floor(totalPool / activeMembers.length)
        const remainder = totalPool - sharePerPerson * activeMembers.length

        for (let i = 0; i < activeMembers.length; i++) {
          const member = activeMembers[i]
          const amount = sharePerPerson + (i === 0 ? remainder : 0)

          // 更新用户余额
          await db.collection('users').where({ openid: member.openid }).update({
            data: {
              coin_balance: _.inc(amount),
              total_success: _.inc(1),
              total_coins_won: _.inc(amount)
            }
          })

          // 记录流水
          await db.collection('coin_transactions').add({
            data: {
              user_id: member.openid,
              type: 'income',
              amount,
              reason: `「${room.title}」结算分红`,
              room_id: room._id,
              createdAt: db.serverDate()
            }
          })
        }
      } else {
        // 全军覆没：按比例返还押金
        const returnPerPerson = Math.floor(room.bet_coin * 0.8)
        for (const member of room.members) {
          await db.collection('users').where({ openid: member.openid }).update({
            data: { coin_balance: _.inc(returnPerPerson) }
          })

          await db.collection('coin_transactions').add({
            data: {
              user_id: member.openid,
              type: 'income',
              amount: returnPerPerson,
              reason: `「${room.title}」全军覆没返还`,
              room_id: room._id,
              createdAt: db.serverDate()
            }
          })
        }
      }

      // 更新房间状态
      await db.collection('rooms').doc(room._id).update({
        data: { status: 'finished' }
      })

      settledCount++
    }

    return {
      code: 0,
      msg: `结算完成，共处理 ${settledCount} 个房间`,
      data: { settledCount }
    }
  } catch (err) {
    return { code: -1, msg: '结算失败: ' + err.message }
  }
}
