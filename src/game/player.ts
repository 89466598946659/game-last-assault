import type { Pose } from '../render/actors'
import { groundY, maxLives, spawnProtection } from './constants'
import { Gun } from './weapons'

// 玩家的状态与姿势。移动、射击和拾取由 Run 处理。
export class Player {
  score = 0
  constructor(readonly partner = false) {}
  x = 64
  y = groundY
  vy = 0
  // 水平速度。冰面上逐渐变化，其余地面直接等于输入速度。
  vx = 0
  // 踩在冰面上，或从冰面起跳后尚未落地。
  skating = false
  dir = 1
  angle = 0
  low = false
  moving = false
  stride = 0
  landing = 0
  kick = 0
  // 脚下承托面的高度，腾空时为 0。
  floor = groundY
  // 离开平台后仍可起跳的时间，以及提前按跳的缓冲时间。
  grace = 0.1
  buffer = 0
  // 按下跳键穿过钢架后，松开之前不连跳。
  dropped = false
  // 抓着吊索，只在撤离时使用。
  hang = false
  cooldown = 0
  spreadRounds = 0
  // 按住开火以来 M 已连射的发数，松开、重按或换枪后清零。
  streak = 0
  followUpThreshold = 0
  protection = spawnProtection
  respawn = 0
  // 通关后跑进门里的进度，1 为完全消失在门内。
  entered = 0
  lives = maxLives
  get active() {
    return this.lives > 0 && this.respawn === 0
  }
  // 头顶离脚底的高度，趴下和站立各一个值。各招式的宽严不同，按需传入，默认取身体的实际高度。
  height(low = 11, standing = 32) {
    return this.low ? low : standing
  }
  // 复活后的无敌期内忽隐忽现，每秒约 6 次，这里返回此刻是否隐去。
  faded(time: number) {
    return this.protection > 0 && Math.floor(time * 12) % 2 === 1
  }
  gun: Gun = Gun.rifle
  boosted = false
  // 敌人瞄准的高度（腰部）。玩家子弹的出生点不用它，用 muzzle 算出的枪口。
  get aimY() {
    return this.y - (this.low ? 8 : 18)
  }
  // 当前绘制姿势。绘制、枪口位置和受击判定都从这里取，保证三者用的是同一帧。
  pose(time: number): Pose {
    return {
      time,
      partner: this.partner,
      step: this.moving && this.floor ? this.stride : undefined,
      air: !this.floor ? this.vy : undefined,
      low: this.low,
      hang: this.hang,
      kick: this.kick,
      landing: this.landing,
    }
  }
}
