// 云客户端：班级榜和存档码共用一份。
//
// SDK 是 index.html 里同步加载的 CDN IIFE（window.WorkBuddyCloud），所以这里
// 只负责"建一次"，不判断加载成功与否的后果——加载失败就返回 null，
// 调用方各自给出"连不上"的提示，绝不假装写成功了。
//
// 注意 endpoint 必须和发布域名一致：云端按 Origin 精确匹配，换了域名就全挂。

const CONFIG = {
  endpoint: 'https://polarization-gate.app.workbuddy.host',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  publishableKey: 'wbpk_m30XdBHdjiinQ0LIbDffuF_r4NOd9pw7fnndm7jqjPSlJyGvAS5fcJh',
};

let client = null;
let tried = false;

export function cloud() {
  if (tried) return client;
  tried = true;
  try {
    const factory = window.WorkBuddyCloud?.createWorkBuddyCloud;
    if (typeof factory === 'function') client = factory(CONFIG);
  } catch {
    client = null;
  }
  return client;
}

export function cloudReady() {
  return Boolean(cloud());
}

// 把后端错误翻译成一句人话。各页面在上面再包一层自己的措辞。
export function reason(error) {
  const code = error?.code;
  if (code === '42P01') return '云端的表还没建好';
  if (code === '42501') return '云端拒绝了这次读写';
  if (code === '23505') return '这条记录已经存在';
  const msg = error?.message || '';
  if (/Failed to fetch|NetworkError|Network request failed/i.test(msg)) return '连不上云端，检查一下网络';
  return msg ? msg.slice(0, 60) : '云端没有响应';
}
