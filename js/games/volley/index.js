import {arena} from '../jelly/arena.js'
import {createVolley,stepVolley,COURTS} from './logic.js'
import {createBot} from './bot.js'
import {createView} from './view.js'

export function createInitial(ctx) {
  const {round:r,startedAt:at}=ctx.room()
  return {t:'volley',r,at,score:{host:0,guest:0},winner:null}
}

export function mount(container,ctx) {
  return arena(container,ctx,{create:createVolley,step:stepVolley,names:COURTS,bot:createBot,view:createView})
}
