const crypto = require('crypto');
const http = require('http');

function md5(str) {
  return crypto.createHash('md5').update(str).digest('hex');
}

const uri = '/axis-cgi/mjpg/video.cgi';
http.get('http://10.8.75.243' + uri, res => {
  const authHeader = res.headers['www-authenticate'] || '';
  const realmMatch = authHeader.match(/realm="([^"]+)"/);
  const nonceMatch = authHeader.match(/nonce="([^"]+)"/);
  const qopMatch = authHeader.match(/qop="([^"]+)"/);
  
  const realm = realmMatch ? realmMatch[1] : '';
  const nonce = nonceMatch ? nonceMatch[1] : '';
  const qop = qopMatch ? qopMatch[1] : 'auth';
  
  const user = 'root';
  const pass = 'Etc@1234';
  const method = 'GET';
  const cnonce = crypto.randomBytes(8).toString('hex');
  const nc = '00000001';
  
  const ha1 = md5(user + ':' + realm + ':' + pass);
  const ha2 = md5(method + ':' + uri);
  const response = md5(ha1 + ':' + nonce + ':' + nc + ':' + cnonce + ':' + qop + ':' + ha2);
  
  const digest = `Digest username="${user}", realm="${realm}", nonce="${nonce}", uri="${uri}", qop=${qop}, nc=${nc}, cnonce="${cnonce}", response="${response}"`;
  
  http.get({
    host: '10.8.75.243',
    port: 80,
    path: uri,
    headers: { 'Authorization': digest }
  }, res2 => {
    console.log('MJPEG STREAM STATUS:', res2.statusCode, 'CONTENT-TYPE:', res2.headers['content-type']);
    res2.destroy();
  });
});
