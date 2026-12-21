<?php
// Configuração do envio de e-mail. COPIAR para fora de public_html, com o nome emma-mail.php
// (no servidor: /home/talkhiemma/emma-mail.php) e escrever a palavra-passe da caixa envio@.
return [
    'host'     => 'mail.hiemma.online',
    'port'     => 465,
    'secure'   => 'ssl',
    'auth'     => true,
    'username' => 'envio@hiemma.online',
    'password' => '',                        // <- colar aqui a palavra-passe
    'from'     => 'envio@hiemma.online',
    'to'       => 'hello@hiemma.online',     // quem recebe os pedidos
];
