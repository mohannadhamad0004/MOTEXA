import {createHmac} from 'node:crypto';

function relayUrls(value: string | undefined, schemes: string[]) {
  return (value?.split(',') ?? []).map(url => url.trim()).filter(url => {
    const parts = /^(stun|turn|turns):([^/?#\s]+)(?:\?transport=(udp|tcp))?$/.exec(url);
    if (!parts || !schemes.includes(parts[1]) || (parts[1] === 'turns' && parts[3] === 'udp')) return false;
    try {
      const endpoint = new URL('http://' + parts[2]);
      return Boolean(endpoint.hostname) && !endpoint.username && !endpoint.password && !parts[2].includes('\\');
    } catch {
      return false;
    }
  });
}

function turnConfig(env: NodeJS.ProcessEnv) {
  return {urls: relayUrls(env.MOTEXA_TURN_URLS, ['turn','turns']), secret: env.MOTEXA_TURN_SECRET};
}

export function turnIsConfigured(env: NodeJS.ProcessEnv = process.env) {
  const {urls, secret} = turnConfig(env);
  return urls.length > 0 && Boolean(secret?.trim());
}

export function consultationIceServers(userId: string, env: NodeJS.ProcessEnv = process.env, now = Date.now()) {
  const {urls, secret} = turnConfig(env);
  const stun = relayUrls(env.MOTEXA_STUN_URLS, ['stun']);
  const servers: {urls: string[]; username?: string; credential?: string}[] = [];
  if (stun.length) servers.push({urls: stun});
  if (urls.length && secret?.trim()) {
    const username = Math.floor(now / 1000 + 4 * 3600) + ':' + userId;
    servers.push({urls, username, credential: createHmac('sha1', secret).update(username).digest('base64')});
  }
  return servers;
}
