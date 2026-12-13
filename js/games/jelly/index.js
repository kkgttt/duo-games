import {arena} from './arena.js'
import {createJelly,stepJelly,JELLY_SCENES,jellyTimeout} from './logic.js'
import {createBot} from './bot.js'
import {createView} from './view.js'

export function createInitial(ctx) {
  const {round:r,startedAt:at}=ctx.room()
  return {t:'jelly',r,at,score:{host:0,guest:0},winner:null}
}

export function mount(container,ctx) {
  return arena(container,ctx,{create:createJelly,step:stepJelly,names:JELLY_SCENES,bot:createBot,view:createView,timeout:jellyTimeout})
}
