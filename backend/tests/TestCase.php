<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    public function createApplication()
    {
        $app = parent::createApplication();

        if (empty($app['config']->get('app.key'))) {
            $app['config']->set('app.key', 'base64:2fl+Ktvkfl+Fuz4Qp/1SeEuLTUkg5OuJYoQL32KEdf0=');
        }

        return $app;
    }
}
