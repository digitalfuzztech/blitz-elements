<?php
declare(strict_types=1);
// The deployment packager installs a separate bootstrap pointing outside webroot.
require dirname(__DIR__) . '/bootstrap.php';
(new \Blitz\Http\Application())->run();
