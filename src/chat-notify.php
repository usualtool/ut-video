<?php
$jobDir = isset($argv[1]) ? $argv[1] : '';
$statusFile = $jobDir . DIRECTORY_SEPARATOR . 'status.json';
$jobFile = $jobDir . DIRECTORY_SEPARATOR . 'job.json';
if ($jobDir === '' || !is_file($jobFile)) {
    exit(1);
}
$root = dirname(__DIR__, 4);
if (!defined('UTF_ROOT')) {
    define('UTF_ROOT', $root);
}
if (!defined('OPEN_ROOT')) {
    define('OPEN_ROOT', UTF_ROOT . '/open');
}
require UTF_ROOT . '/autoload.php';

use usualtool\Lib\Data;
use usualtool\Lib\Inc;

$deadline = time() + 1800;
$state = '';
$data = array();
while (time() < $deadline) {
    $data = is_file($statusFile) ? json_decode((string)file_get_contents($statusFile), true) : array();
    $data = is_array($data) ? $data : array();
    $state = (string)($data['state'] ?? '');
    if ($state === 'done' || $state === 'error') {
        break;
    }
    sleep(10);
}
$job = json_decode((string)file_get_contents($jobFile), true);
$template = (string)($job['template'] ?? '');
$title = trim((string)($job['props']['title'] ?? ''));
$question = '视频任务(' . $template . ')' . ($title !== '' ? '：' . $title : '');
$id = basename($jobDir);
$now = date('Y-m-d H:i:s');
if ($state === 'done') {
    $publicFile = (string)($data['publicFile'] ?? '');
    if ($publicFile === '' || !is_file($publicFile)) {
        $publicFile = OPEN_ROOT . '/assets/upload/ai/' . $id . '.mp4';
    }
    if (is_file($publicFile)) {
        $cfg = Inc::GetConfig();
        $appurl = rtrim((string)($cfg['APPURL'] ?? ''), '/');
        $answer = '视频地址：' . $appurl . '/assets/upload/ai/' . $id . '.mp4';
        Data::InsertData('cms_ai_chat', array('lb' => '?', 'uid' => '?', 'question' => '?', 'answer' => '?', 'qtime' => '?', 'atime' => '?'), array(1, 0, $question, $answer, $now, $now));
        exit(0);
    }
    $answer = '视频生成失败：成片未产出';
} else {
    $answer = '视频生成失败：' . (string)($data['message'] ?? ($state === '' ? '渲染超时' : '未知原因'));
}
Data::InsertData('cms_ai_chat', array('lb' => '?', 'uid' => '?', 'question' => '?', 'answer' => '?', 'qtime' => '?', 'atime' => '?'), array(1, 0, $question, $answer, $now, $now));
exit(1);
