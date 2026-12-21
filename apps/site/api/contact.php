<?php
declare(strict_types=1);
// Recebe o formulário da página e envia dois e-mails: o pedido à equipa e a confirmação a quem pediu.
use PHPMailer\PHPMailer\PHPMailer;
require __DIR__ . '/lib/Exception.php';
require __DIR__ . '/lib/PHPMailer.php';
require __DIR__ . '/lib/SMTP.php';

date_default_timezone_set('Europe/Lisbon');
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
function reply(int $status, string $code): never { http_response_code($status); echo json_encode(['ok' => $status === 200, 'code' => $code]); exit; }

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') reply(405, 'method');
// os browsers enviam sempre Origin (ou, no mínimo, Referer) num POST: sem nenhum dos dois é um robô a postar diretamente
$origin = $_SERVER['HTTP_ORIGIN'] ?? ($_SERVER['HTTP_REFERER'] ?? '');
if ($origin === '' || parse_url($origin, PHP_URL_HOST) !== parse_url('http://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST)) reply(403, 'origin');

$field = fn(string $k, int $max) => mb_substr(trim((string)($_POST[$k] ?? '')), 0, $max);
$line = fn(string $v) => trim(preg_replace('/[\r\n\t\x00-\x1F]+/u', ' ', $v));
// Spam: responde como se tivesse corrido bem (o robô não aprende nada) mas não envia nada.
$spam = fn() => reply(200, 'sent');
if ($field('website', 100) !== '') $spam();                                // armadilha para robôs
$took = (int)$field('t', 10);                                              // ms desde que o formulário abriu (preenchido pelo script)
if ($took < 4000 || $took > 7200000) $spam();                              // sem script ou rápido demais para ser uma pessoa
$name = $line($field('name', 80));
$email = $line($field('email', 160));
$company = $line($field('company', 120));
$phone = $line($field('phone', 40));
$message = $field('message', 2000);
$interest = $field('interest', 10) === 'demo' ? 'demo' : 'talk';
$lang = in_array($field('lang', 2), ['pt', 'en', 'es'], true) ? $field('lang', 2) : 'pt';
// o nome vai no e-mail de confirmação: sem endereços, para não servir de veículo de spam
if (mb_strlen($name) < 2 || preg_match('~(https?:|www\.|://|@|\.[a-z]{2,}/)~i', $name)) reply(422, 'name');
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) reply(422, 'email');
if ($field('consent', 5) === '') reply(422, 'consent');
// ligações, HTML e conteúdo típico de spam: só há texto livre no campo da mensagem, e só uma ligação no máximo
$url = '~(https?:|www\.|://|[a-z0-9-]+\.(?:com|net|org|ru|cn|xyz|top|click|site|online|info|biz|shop|link)/)~i';
foreach ([$company, $phone] as $v) if (preg_match($url, $v) || preg_match('~[<>]~', $v)) $spam();
if (preg_match('~[<>]|\[/?(?:url|link)|<a\s~i', $message) || preg_match_all($url, $message) > 1) $spam();
if (preg_match('~(seo|backlink|crypto|bitcoin|casino|viagra|loan|forex|telegram|whatsapp\s*\+|rank(?:ing)? your|guest post|web ?design services)~i', $message . ' ' . $company)) $spam();
if (preg_match('~[\x{0400}-\x{04FF}\x{4E00}-\x{9FFF}\x{0600}-\x{06FF}]~u', $name . $company . $message)) $spam();   // cirílico, chinês, árabe
if (preg_match('~^[^@]+@(?:mailinator|guerrillamail|10minutemail|tempmail|yopmail|trashmail|sharklasers)\.~i', $email)) $spam();

// no máximo 3 pedidos por hora de cada endereço e 40 no total
$dir = sys_get_temp_dir() . '/emma-contact';
@mkdir($dir, 0700, true);
foreach ([[$dir . '/' . hash('sha256', $_SERVER['REMOTE_ADDR'] ?? '?'), 3], [$dir . '/all', 40]] as [$file, $max]) {
    $h = fopen($file, 'c+'); if (!$h) continue;
    flock($h, LOCK_EX);
    $hits = array_values(array_filter(array_map('intval', explode("\n", stream_get_contents($h) ?: '')), fn($t) => $t > time() - 3600));
    if (count($hits) >= $max) { fclose($h); reply(429, 'rate'); }
    $hits[] = time(); ftruncate($h, 0); rewind($h); fwrite($h, implode("\n", $hits)); fclose($h);
}

$path = getenv('EMMA_MAIL_CONFIG') ?: dirname(rtrim($_SERVER['DOCUMENT_ROOT'] ?? __DIR__, '/')) . '/emma-mail.php';
$cfg = is_file($path) ? require $path : null;
if (!$cfg || ($cfg['auth'] && $cfg['password'] === '')) { error_log('emma-contact: envio por configurar (' . $path . ')'); reply(503, 'config'); }

function mailer(array $cfg): PHPMailer {
    $m = new PHPMailer(true);
    $m->isSMTP(); $m->Host = $cfg['host']; $m->Port = $cfg['port']; $m->SMTPSecure = $cfg['secure']; $m->SMTPAutoTLS = $cfg['secure'] !== '';
    $m->SMTPAuth = $cfg['auth']; $m->Username = $cfg['username']; $m->Password = $cfg['password'];
    $m->CharSet = 'UTF-8'; $m->Timeout = 12; $m->isHTML(true);
    $m->setFrom($cfg['from'], 'Emma');
    $logo = __DIR__ . '/../assets/email-logo.png';
    if (is_file($logo)) $m->addEmbeddedImage($logo, 'emma-logo', 'emma.png');
    return $m;
}
$h = fn(string $v) => htmlspecialchars($v, ENT_QUOTES, 'UTF-8');
$shell = fn(string $body, string $foot) => '<!doctype html><html><body style="margin:0;background:#f5f2ea;padding:24px 12px;font-family:Helvetica,Arial,sans-serif;color:#202522">'
    . '<table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dfe0d6;border-radius:16px;border-collapse:separate"><tr><td style="padding:28px 28px 8px"><img src="cid:emma-logo" width="120" alt="Emma"></td></tr>'
    . '<tr><td style="padding:8px 28px 24px;font-size:15px;line-height:1.6">' . $body . '</td></tr>'
    . '<tr><td style="padding:16px 28px;background:#173d32;color:#b4c7b5;font-size:12px;line-height:1.5;border-radius:0 0 15px 15px">' . $foot . '</td></tr></table></body></html>';

$first = explode(' ', $name)[0];
$T = [
 'pt' => ['demo' => ['subject' => 'Recebemos o seu pedido de demonstração', 'lead' => 'Recebemos o seu pedido de demonstração da Emma. Vamos propor-lhe uma data e preparar um exemplo de chamada para o seu tipo de negócio.'],
          'talk' => ['subject' => 'Recebemos a sua mensagem', 'lead' => 'Obrigada por querer falar com a Emma. Recebemos o seu contacto e vamos responder para combinar a melhor forma de a experimentar.'],
          'hi' => 'Olá', 'next' => 'Respondemos por este e-mail, normalmente em um a dois dias úteis.', 'sign' => 'Até breve,<br>A equipa da Emma', 'foot' => 'Emma — Cada conversa conta. · hiemma.online<br>Recebeu este e-mail porque preencheu o formulário em hiemma.online. Se não foi você, ignore-o.'],
 'en' => ['demo' => ['subject' => 'We received your demo request', 'lead' => 'We received your request for an Emma demo. We will suggest a time and prepare a sample call for your kind of business.'],
          'talk' => ['subject' => 'We received your message', 'lead' => 'Thank you for wanting to talk to Emma. We have your details and will reply to arrange the best way for you to try it.'],
          'hi' => 'Hello', 'next' => 'We will reply to this address, usually within one or two working days.', 'sign' => 'Speak soon,<br>The Emma team', 'foot' => 'Emma — Every conversation matters. · hiemma.online<br>You received this because the form on hiemma.online was filled in with your address. If that was not you, please ignore it.'],
 'es' => ['demo' => ['subject' => 'Hemos recibido su solicitud de demo', 'lead' => 'Hemos recibido su solicitud de una demo de Emma. Le propondremos una fecha y prepararemos una llamada de ejemplo para su tipo de negocio.'],
          'talk' => ['subject' => 'Hemos recibido su mensaje', 'lead' => 'Gracias por querer hablar con Emma. Tenemos sus datos y le responderemos para acordar la mejor forma de probarla.'],
          'hi' => 'Hola', 'next' => 'Responderemos a este correo, normalmente en uno o dos días laborables.', 'sign' => 'Hasta pronto,<br>El equipo de Emma', 'foot' => 'Emma — Cada conversación cuenta. · hiemma.online<br>Ha recibido este correo porque se rellenó el formulario de hiemma.online con su dirección. Si no fue usted, ignórelo.'],
];
$t = $T[$lang];

try {
    // 1. o pedido para a equipa
    $m = mailer($cfg);
    $m->addAddress($cfg['to']);
    $m->addReplyTo($email, $name);
    $label = $interest === 'demo' ? 'Demonstração' : 'Falar com a Emma';
    $m->Subject = "Novo pedido ($label): $name" . ($company !== '' ? " · $company" : '');
    $rows = ['Pedido' => $label, 'Nome' => $name, 'E-mail' => $email, 'Empresa' => $company ?: '—', 'Telefone' => $phone ?: '—', 'Língua' => strtoupper($lang), 'Mensagem' => $message ?: '—'];
    $table = '';
    foreach ($rows as $k => $v) $table .= '<tr><td style="padding:8px 12px 8px 0;color:#5a645d;vertical-align:top;border-top:1px solid #dfe0d6">' . $k . '</td><td style="padding:8px 0;border-top:1px solid #dfe0d6">' . nl2br($h($v)) . '</td></tr>';
    $m->Body = $shell('<p style="margin:0 0 12px;font-size:18px;font-weight:bold">Novo pedido do site</p><table role="presentation" width="100%" style="border-collapse:collapse">' . $table . '</table><p style="margin:16px 0 0;color:#5a645d">Responda a este e-mail para falar com ' . $h($first) . '.</p>', 'Formulário de hiemma.online · ' . date('d/m/Y H:i'));
    $m->AltBody = implode("\n", array_map(fn($k, $v) => "$k: $v", array_keys($rows), $rows));
    $m->send();
} catch (Throwable $e) {
    error_log('emma-contact: ' . $e->getMessage());
    reply(502, 'send');
}
try {
    // 2. a confirmação para quem pediu (sem repetir o texto livre que escreveu)
    $c = mailer($cfg);
    $c->addAddress($email, $name);
    $c->addReplyTo($cfg['to'], 'Emma');
    $c->Subject = $t[$interest]['subject'];
    $c->Body = $shell('<p style="margin:0 0 14px;font-size:20px;font-weight:bold">' . $t['hi'] . ' ' . $h($first) . ',</p><p style="margin:0 0 14px">' . $t[$interest]['lead'] . '</p><p style="margin:0 0 18px">' . $t['next'] . '</p><p style="margin:0">' . $t['sign'] . '</p>', $t['foot']);
    $c->AltBody = $t['hi'] . ' ' . $first . ",\n\n" . $t[$interest]['lead'] . "\n\n" . $t['next'] . "\n\n" . str_replace('<br>', "\n", $t['sign']);
    $c->send();
} catch (Throwable $e) {
    error_log('emma-contact confirmação: ' . $e->getMessage());   // o pedido chegou à equipa: para a pessoa está feito
}
reply(200, 'sent');
