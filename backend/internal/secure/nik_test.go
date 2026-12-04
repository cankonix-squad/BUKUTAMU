package secure

import (
	"bytes"
	"testing"
)

func TestEncryptDecrypt(t *testing.T) {
	key := bytes.Repeat([]byte{1}, 32)
	c, err := NewNIKCipher(key, key)
	if err != nil {
		t.Fatal(err)
	}
	nik := "3273010101900001"
	enc, err := c.Encrypt(nik)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(enc, []byte(nik)) {
		t.Fatal("NIK terlihat di ciphertext")
	}
	got, err := c.Decrypt(enc)
	if err != nil || got != nik {
		t.Fatalf("decrypt = %q, %v", got, err)
	}
	if !bytes.Equal(c.Hash(nik), c.Hash(nik)) {
		t.Fatal("hash tidak deterministik")
	}
}

func TestMaskAndValid(t *testing.T) {
	if MaskNIK("3273010101900001") != "3273********0001" {
		t.Fatal("mask salah")
	}
	if ValidNIK("12345") || !ValidNIK("3273010101900001") || ValidNIK("327301010190000a") {
		t.Fatal("validasi salah")
	}
	if got := MaskHP("08123456789"); got != "0812****789" {
		t.Fatalf("mask HP = %q", got)
	}
	if got := MaskHP(""); got != "" {
		t.Fatalf("mask HP kosong = %q", got)
	}
	if got := MaskTanggalLahir("1990-01-15"); got != "**-**-1990" {
		t.Fatalf("mask tanggal lahir = %q", got)
	}
}

func TestHashUID(t *testing.T) {
	key := bytes.Repeat([]byte{2}, 32)
	c, err := NewNIKCipher(key, key)
	if err != nil {
		t.Fatal(err)
	}
	a := c.HashUID("04A1B2C3D4E5F6")
	if !bytes.Equal(a, c.HashUID("04:a1:b2:c3:d4:e5:f6")) {
		t.Fatal("UID harus dinormalisasi sebelum di-hash")
	}
	if bytes.Equal(a, c.HashUID("04A1B2C3D4E5F7")) {
		t.Fatal("UID berbeda harus menghasilkan hash berbeda")
	}
	if bytes.Equal(a, c.Hash("04A1B2C3D4E5F6")) {
		t.Fatal("hash UID harus terpisah dari hash NIK")
	}
}
