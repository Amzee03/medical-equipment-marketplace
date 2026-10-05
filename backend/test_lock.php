<?php
use Illuminate\Support\Facades\DB;
use App\Services\RentalAvailabilityService;

DB::transaction(function() {
    $rentalService = app(RentalAvailabilityService::class);
    $result = $rentalService->checkAvailability(1, '2026-10-09', '2026-10-10', true);
    print_r($result);
});
