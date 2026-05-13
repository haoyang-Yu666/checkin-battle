const formatTime = date => {
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hour = date.getHours()
  const minute = date.getMinutes()
  const second = date.getSeconds()
  return `${[year, month, day].map(formatNumber).join('/')} ${[hour, minute, second].map(formatNumber).join(':')}`
}

const formatDate = date => {
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  return `${year}-${formatNumber(month)}-${formatNumber(day)}`
}

const formatNumber = n => {
  n = n.toString()
  return n[1] ? n : `0${n}`
}

// 比较当前时间是否已过截止时间（如 "08:00"）
const isPastDeadline = (deadlineTime) => {
  const now = new Date()
  const [h, m] = deadlineTime.split(':').map(Number)
  return now.getHours() > h || (now.getHours() === h && now.getMinutes() >= m)
}

// 计算剩余天数（含今天）
const daysRemaining = (endDate) => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const end = new Date(endDate)
  end.setHours(0, 0, 0, 0)
  const diff = Math.ceil((end - today) / (1000 * 60 * 60 * 24))
  return Math.max(0, diff)
}

// 计算已过天数
const daysElapsed = (startDate) => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const start = new Date(startDate)
  start.setHours(0, 0, 0, 0)
  return Math.floor((today - start) / (1000 * 60 * 60 * 24)) + 1
}

// 获取今天的日期字符串 YYYY-MM-DD
const getToday = () => formatDate(new Date())

// 为云数据库生成简易唯一 ID（非必要，云数据库自动生成）
const genId = () => {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5)
}

module.exports = {
  formatTime,
  formatDate,
  formatNumber,
  isPastDeadline,
  daysRemaining,
  daysElapsed,
  getToday,
  genId
}
