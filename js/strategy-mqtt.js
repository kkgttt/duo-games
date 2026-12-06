// MQTT 信令策略：单独打包成 strategy-mqtt.js，只有轮到它时才由 net.js 动态加载，
// 避免把 ~490 KB 的 mqtt 库塞进首屏的 app.js。
import {joinRoom, defaultRelayUrls} from '../vendor/trystero/mqtt/index.mjs'

window.__duoMqtt = {joinRoom, defaultRelayUrls}
