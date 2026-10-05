<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement("ALTER TABLE rental_items DROP CONSTRAINT rental_items_rental_status_check");
            DB::statement("ALTER TABLE rental_items ADD CONSTRAINT rental_items_rental_status_check CHECK (rental_status::text IN ('awaiting_ktp_verification'::text, 'confirmed'::text, 'active'::text, 'awaiting_return'::text, 'overdue'::text, 'returned'::text, 'completed'::text))");
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement("ALTER TABLE rental_items DROP CONSTRAINT rental_items_rental_status_check");
            DB::statement("ALTER TABLE rental_items ADD CONSTRAINT rental_items_rental_status_check CHECK (rental_status::text IN ('confirmed'::text, 'active'::text, 'awaiting_return'::text, 'overdue'::text, 'returned'::text, 'completed'::text))");
        }
    }
};
