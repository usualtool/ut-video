<?php
/**
 * UT Video Composer 插件
 *
 * Composer 只执行根项目 scripts，依赖包自身的 post-install-cmd 不会触发。
 * 本插件让 usualtool/ut-video 在被 require / update 时自动收到包事件，
 * 并拉起 install-engine.php 完成渲染引擎依赖装配（engine 拷贝、npm 依赖、
 * chrome 探测/下载、ffmpeg/ffprobe 探测），实现
 * `composer require usualtool/ut-video` 一步到位，无需额外处理。
 *
 * 兼容 composer-plugin-api ^1.0 与 ^2.0。
 */
namespace UsualTool\Video;

use Composer\Composer;
use Composer\EventDispatcher\EventSubscriberInterface;
use Composer\IO\IOInterface;
use Composer\Plugin\PluginInterface;
use Composer\DependencyResolver\Operation\InstallOperation;
use Composer\DependencyResolver\Operation\UpdateOperation;
use Composer\Installer\PackageEvent;

class Plugin implements PluginInterface, EventSubscriberInterface
{
    /** @var IOInterface */
    protected $io;

    public function activate(Composer $composer, IOInterface $io): void
    {
        $this->io = $io;
    }

    public function deactivate(Composer $composer, IOInterface $io): void
    {
    }

    public function uninstall(Composer $composer, IOInterface $io): void
    {
    }

    public static function getSubscribedEvents(): array
    {
        return [
            'post-package-install' => 'onPackageEvent',
            'post-package-update'  => 'onPackageEvent',
        ];
    }

    /**
     * 仅处理本包的 install/update 事件，自动装配引擎依赖
     */
    public function onPackageEvent(PackageEvent $event): void
    {
        $op = $event->getOperation();
        $package = null;
        if ($op instanceof InstallOperation) {
            $package = $op->getPackage();
        } elseif ($op instanceof UpdateOperation) {
            $package = $op->getTargetPackage();
        }
        if ($package === null || $package->getName() !== 'usualtool/ut-video') {
            return;
        }
        $installer = __DIR__ . DIRECTORY_SEPARATOR . '..' . DIRECTORY_SEPARATOR . 'install-engine.php';
        if (!is_file($installer)) {
            return;
        }
        $this->io->write('<info>[ut-video] installing engine dependencies (node deps / chrome / ffmpeg probe)...</info>');
        $code = 0;
        passthru(escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg($installer), $code);
        if ($code !== 0) {
            $this->io->writeError('<warning>[ut-video] engine install failed, run manually: php vendor/usualtool/ut-video/install-engine.php</warning>');
        }
    }
}
