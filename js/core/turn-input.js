// 同一房间的两次触控可以同时到达。排队后重新读取房主状态再应用动作。
export function createTurnInput(ctx, channel, apply) {
  let active = true
  let tail = Promise.resolve()
  function accept(role, move) {
    tail = tail
      .then(async () => {
        if (!active || !ctx.isHost || !ctx.live()) return
        const current = ctx.state()
        const next = apply(current, role, move)
        if (next !== current) await ctx.setState(next)
      })
      .catch(() => {
        if (active) ctx.toast('动作同步中，请重试')
      })
  }
  return {
    submit(move) {
      if (!active || !ctx.live()) return
      if (ctx.isHost) accept('host', move)
      else ctx.send(channel, move)
    },
    receive(name, move, from) {
      if (ctx.isHost && name === channel && from && from === ctx.otherId) accept('guest', move)
    },
    destroy() {
      active = false
    }
  }
}
