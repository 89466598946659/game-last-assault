// 画布上反复使用的颜色和字体。DOM 界面的对应变量在 styles/tokens.css，改队伍色时两边一起改。
export const fonts = {
  digits: '"DIN Condensed", "DIN Alternate", Bahnschrift, "Arial Narrow", "PingFang SC", sans-serif',
  text: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif',
}
export const ink = '#f1ead8',
  muted = '#a59d8a',
  amber = '#e8a23e',
  danger = '#e5533b',
  hairline = 'rgba(241, 234, 216, 0.16)',
  textShadow = '#000c'

// outline 是实心圆弹的深色描边。
export const teamColors = {
  hero: { label: '#86bfdc', shot: '#159aff', outline: '#071c38', flash: '#d8f1ff' },
  partner: { label: '#e3c66c', shot: '#ffda08', outline: '#382807', flash: '#fffbd2' },
  enemy: { label: '#ff5649', shot: '#ff242c', outline: '#38070e', flash: '#ffded5' },
}
export type Team = keyof typeof teamColors
export const teamOf = (partner: boolean) => (partner ? teamColors.partner : teamColors.hero)
