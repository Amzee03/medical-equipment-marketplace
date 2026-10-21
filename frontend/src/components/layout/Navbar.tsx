"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { useAuthStore } from "@/store/authStore";
import { apiClient } from "@/lib/api-client";

export const Navbar = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { user, clearAuth } = useAuthStore();

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleLogout = async () => {
    try {
      await apiClient.post("/api/auth/logout");
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      clearAuth();
      window.location.href = "/login";
    }
  };

  const toggleMobileMenu = () => setIsMobileMenuOpen(!isMobileMenuOpen);

  return (
    <nav className="bg-primary-container text-white sticky top-0 z-40 w-full shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <div className="flex-shrink-0 flex items-center gap-2.5">
            <div className="bg-white p-1.5 rounded-full">
              <Image src="/sariguntur.jpeg" alt="Logo SariGuntur Medical" width={30} height={30} className="rounded-sm object-contain" />
            </div>
            <Link href="/" className="font-bold text-xl tracking-tight">
              SariGuntur Medical
            </Link>
          </div>

          {/* Desktop Nav Items */}
          <div className="hidden md:flex flex-1 items-center justify-center space-x-8">
            <Link href="/" className="hover:text-secondary-container transition-colors font-medium">
              Beranda
            </Link>
            <Link href="/#kategori" className="hover:text-secondary-container transition-colors font-medium">
              Kategori
            </Link>
            <Link href="/produk" className="hover:text-secondary-container transition-colors font-medium">
              Produk
            </Link>
          </div>

          {/* Right section (Search, Cart, User, Logout) */}
          <div className="hidden md:flex items-center space-x-3">
            <div className="relative">
              <input
                type="text"
                placeholder="Cari produk..."
                className="bg-white/10 text-white placeholder:text-white/60 border border-white/20 rounded-full py-1.5 pl-4 pr-10 focus:outline-none focus:border-white focus:bg-white/20 transition-colors text-sm w-48 lg:w-64"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-white/60">
                <Icon name="Search" size="sm" variant="inherit" />
              </div>
            </div>
            <Link href="/keranjang" className="p-2 hover:bg-white/10 rounded-full transition-colors relative">
              <Icon name="ShoppingCart" size="md" variant="white" />
            </Link>
            <div className="flex items-center gap-2">
              <Link 
                href="/login" 
                className="p-2 hover:bg-white/10 rounded-full transition-colors flex items-center gap-1.5"
                title={mounted && user ? `Login sebagai: ${user.name}` : "Login"}
              >
                <Icon name="User" size="md" variant="white" />
                {mounted && user && (
                  <span className="text-xs text-white/90 max-w-[90px] truncate hidden lg:inline-block">
                    {user.name.split(" ")[0]}
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Logout Akun"
                className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-full bg-red-600/30 hover:bg-red-600/50 text-red-100 border border-red-400/40 transition-colors"
              >
                <Icon name="LogOut" size="sm" variant="inherit" />
                <span>Logout</span>
              </button>
            </div>
          </div>

          {/* Mobile menu button */}
          <div className="md:hidden flex items-center">
            <button
              onClick={toggleMobileMenu}
              className="p-2 rounded-md hover:bg-white/10 focus:outline-none"
            >
              {isMobileMenuOpen ? (
                <Icon name="X" size="lg" variant="white" />
              ) : (
                <Icon name="Menu" size="lg" variant="white" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="md:hidden bg-primary pb-4 px-4 shadow-lg border-t border-white/10">
          <div className="flex flex-col space-y-2 pt-2 pb-3">
            <Link
              href="/"
              className="px-3 py-2 rounded-md text-base font-medium hover:bg-white/10"
              onClick={toggleMobileMenu}
            >
              Beranda
            </Link>
            <Link
              href="/#kategori"
              className="px-3 py-2 rounded-md text-base font-medium hover:bg-white/10"
              onClick={toggleMobileMenu}
            >
              Kategori
            </Link>
            <Link
              href="/produk"
              className="px-3 py-2 rounded-md text-base font-medium hover:bg-white/10"
              onClick={toggleMobileMenu}
            >
              Produk
            </Link>
          </div>
          <div className="pt-2 border-t border-white/10 flex flex-col space-y-4">
            <div className="relative mt-2">
              <input
                type="text"
                placeholder="Cari produk..."
                className="w-full bg-white/10 text-white placeholder:text-white/60 border border-white/20 rounded-md py-2 pl-4 pr-10 focus:outline-none focus:bg-white/20"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-white/60">
                <Icon name="Search" size="md" variant="inherit" />
              </div>
            </div>
            <div className="flex space-x-2">
              <Link href="/keranjang" className="flex-1" onClick={toggleMobileMenu}>
                <Button variant="outline" className="w-full justify-center bg-white/5 border-white/20 text-white hover:bg-white/10">
                  <Icon name="ShoppingCart" size="sm" variant="inherit" className="mr-2" /> Keranjang
                </Button>
              </Link>
              <Link href="/login" className="flex-1" onClick={toggleMobileMenu}>
                <Button variant="outline" className="w-full justify-center bg-white/5 border-white/20 text-white hover:bg-white/10">
                  <Icon name="User" size="sm" variant="inherit" className="mr-2" /> Masuk
                </Button>
              </Link>
              <Button 
                variant="outline" 
                onClick={() => { toggleMobileMenu(); handleLogout(); }}
                className="justify-center bg-red-600/30 border-red-400/40 text-red-100 hover:bg-red-600/50"
              >
                <Icon name="LogOut" size="sm" variant="inherit" className="mr-1" /> Keluar
              </Button>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
};
