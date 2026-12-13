// 只记录本轮画手的笔迹。撤销以一整笔为单位，不受 50ms 分包间隔影响。
export const BRUSHES = ['蜡笔', '水彩', '铅笔']

export function createBook() {
  const visible = []
  const past = []
  const future = []
  let seq = 0
  function push(change) {
    past.push(change)
    if (past.length > 100) past.shift()
    future.length = 0
  }
  function begin(stroke) {
    visible.push(stroke)
    push({stroke})
  }
  function edit(op) {
    if (op === 'wipe' && visible.length) {
      push({removed: visible.splice(0)})
    } else if (op === 'undo' && past.length) {
      const entry = past.pop()
      if (entry.stroke) visible.pop()
      else for (const line of entry.removed) visible.push(line)
      future.push(entry)
    } else if (op === 'redo' && future.length) {
      const entry = future.pop()
      if (entry.stroke) visible.push(entry.stroke)
      else visible.length = 0
      past.push(entry)
    } else return false
    return true
  }

  // 在同一可靠通道上传笔和编辑指令。序号防重，offset 指向上包末点。
  function receive(data, draw) {
    if (!Number.isSafeInteger(data?.seq) || data.seq <= seq) return false
    if (data.op) {
      if (!edit(data.op)) return false
      draw(null)
    } else {
      const {brush, serial, offset, p, aspect, c, s} = data
      if (!BRUSHES.includes(brush) || !Number.isSafeInteger(serial) || serial < 1 ||
          !Number.isInteger(offset) || offset < 0 || !Array.isArray(p) || !p.length ||
          !Number.isFinite(aspect) || aspect <= 0) return false
      const last = visible[visible.length - 1]
      if (last?.serial === serial) {
        if (offset + 1 !== last.p.length) return false
        const first = last.p.length
        for (let i = 1; i < p.length; i++) last.p.push(p[i])
        draw(last, first)
      } else {
        if (offset !== 0 || serial <= (last?.serial || 0)) return false
        const stroke = {brush, serial, aspect, c, s, p: p.slice()}
        begin(stroke)
        draw(stroke, 0)
      }
    }
    seq = data.seq
    return true
  }

  return {
    visible, begin, edit, receive,
    get canUndo() { return past.length > 0 },
    get canRedo() { return future.length > 0 },
    reset() {
      seq = 0
      visible.length = past.length = future.length = 0
    }
  }
}
