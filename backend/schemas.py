"""Skema request Pydantic untuk API AgroTrace."""
from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=60)
    password: str = Field(..., min_length=1, max_length=120)


class SimulateRequest(BaseModel):
    pupuk_n_pct: float = Field(0.0, ge=0.0, le=100.0, description="Persentase pengurangan pupuk N (0-100%)")
    lpg_pct: float = Field(0.0, ge=0.0, le=50.0, description="Persentase penghematan LPG roasting (0-50%)")
    listrik_pct: float = Field(0.0, ge=0.0, le=100.0, description="Persentase listrik lebih bersih (0-100%)")
    kemasan_pct: float = Field(0.0, ge=0.0, le=50.0, description="Persentase pengurangan bahan kemasan (0-50%)")


class CreateBatchRequest(BaseModel):
    """Skema input 6 tahap rantai pasok untuk membuat dokumen paspor batch baru."""

    # Identitas Batch
    fg_id: str | None = Field(
        default=None,
        description="Opsional; kosongkan untuk auto-generate FG-GYO-YYMM-NNN",
    )
    produk: str = Field(default="Kopi Arabika Gayo Natural - Medium Roast - 200 g", min_length=3, max_length=120)
    is_custom: bool = Field(default=True)

    # Tahap 1 & 2: Kebun, Panen, & Pascapanen
    farm_id: str | None = Field(default=None, max_length=24)
    petani: str = Field(..., min_length=1, max_length=80)
    kabupaten: str = Field(default="Aceh Tengah", min_length=1, max_length=60)
    desa: str = Field(..., min_length=1, max_length=60)
    lat: float = Field(..., ge=-11.0, le=6.5)
    lon: float = Field(..., ge=95.0, le=141.5)
    ketinggian_mdpl: int = Field(default=1400, ge=500, le=2500)
    luas_ha: float = Field(default=2.0, gt=0.0, le=100.0)
    varietas: str = Field(default="Gayo 1", min_length=1, max_length=40)
    praktik_budidaya: Literal["Organik", "Semi-organik", "Konvensional"] = "Organik"

    tgl_panen: date
    berat_ceri_kg: float = Field(..., gt=0.0)
    ceri_merah_persen: float = Field(default=93.5, ge=0.0, le=100.0)
    ceri_apung_persen: float = Field(default=2.0, ge=0.0, le=100.0)
    tgl_mulai_jemur: date | None = None
    lama_jemur_hari: int = Field(default=18, ge=1, le=60)
    tgl_selesai_jemur: date | None = None
    metode_jemur: str = Field(default="Para-para (raised bed)", min_length=1, max_length=60)
    kadar_air_kering_persen: float = Field(default=11.6, ge=5.0, le=25.0)
    pupuk_n_kg: float = Field(..., ge=0.0)
    solar_angkut_liter: float = Field(..., ge=0.0)
    listrik_sortasi_kwh: float = Field(..., ge=0.0)

    # Tahap 3: Green Bean
    tgl_hulling: date
    berat_green_kg: float = Field(..., gt=0.0)
    ukuran_ayakan: str = Field(default="Screen 17", min_length=1, max_length=30)
    cacat_per_300g: int = Field(default=5, ge=0, le=100)
    kadar_air_green_persen: float = Field(default=11.5, ge=5.0, le=25.0)
    skor_cupping: float = Field(default=85.0, ge=50.0, le=100.0)
    gudang: str = Field(default="Gudang Green Bean Takengon", min_length=1, max_length=80)
    listrik_hulling_kwh: float = Field(..., ge=0.0)
    listrik_gudang_kwh: float = Field(..., ge=0.0)

    # Tahap 4: Roasting
    tgl_roasting: date
    mesin: str = Field(default="Roaster drum 15 kg", min_length=1, max_length=60)
    level: str = Field(default="Medium", min_length=1, max_length=30)
    muatan_green_kg: float = Field(..., gt=0.0)
    suhu_charge_c: int = Field(default=198, ge=120, le=260)
    suhu_drop_c: int = Field(default=212, ge=150, le=260)
    durasi_menit: float = Field(default=12.5, gt=0.0, le=60.0)
    susut_persen: float = Field(default=14.5, ge=0.0, le=50.0)
    berat_sangrai_kg: float | None = Field(default=None, gt=0.0)
    lpg_kg: float = Field(..., ge=0.0)
    listrik_roasting_kwh: float = Field(..., ge=0.0)

    # Tahap 5 & 6: Kemas & Distribusi
    tgl_kemas: date
    jumlah_kemasan: int | None = Field(default=None, gt=0)
    tgl_kedaluwarsa: date | None = None
    film_kg: float | None = Field(default=None, ge=0.0)
    kardus_kg: float | None = Field(default=None, ge=0.0)
    listrik_kemas_kwh: float | None = Field(default=None, ge=0.0)
    tujuan_distribusi: str = Field(..., min_length=1, max_length=80)
    tgl_kirim: date | None = None
    jarak_km: float = Field(..., ge=0.0)

    @field_validator("fg_id", "farm_id", mode="before")
    @classmethod
    def _clean_optional_id(cls, v: str | None) -> str | None:
        if v is None:
            return None
        s = str(v).strip()
        return s or None

    @field_validator("fg_id")
    @classmethod
    def _validate_fg_id(cls, v: str | None) -> str | None:
        if v is not None and not all(ch.isalnum() or ch in "-_" for ch in v):
            raise ValueError("fg_id hanya boleh berisi huruf, angka, '-', atau '_'")
        return v

    @model_validator(mode="after")
    def _check_mass_consistency(self) -> "CreateBatchRequest":
        if self.muatan_green_kg > self.berat_green_kg:
            raise ValueError("Muatan green bean roasting tidak boleh melebihi berat green bean lot ini")
        return self
