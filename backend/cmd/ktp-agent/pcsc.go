//go:build windows || (darwin && cgo)

package main

import (
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/ebfe/scard"
)

// pcscReader memakai layanan smart card sistem operasi (WinSCard di Windows,
// PCSC.framework di macOS). Dengan reader contactless seperti ACS ACR1281U-C8,
// agen dapat mendeteksi reader, menunggu kartu ditempel, dan membaca UID kartu
// (KTP-el maupun kartu RFID ISO 14443 A/B).
//
// Membaca data demografi dari chip KTP-el membutuhkan SAM dan SDK resmi dari
// Ditjen Dukcapil. Selama belum tersedia, Baca() mengembalikan errButuhSAM;
// setelah tersedia, implementasikan bacaDemografi di bawah.
type pcscReader struct {
	filter string // potongan nama reader, mis. "PICC" (antarmuka contactless ACR1281U)
}

var errButuhSAM = errors.New("kartu terbaca, tetapi data chip KTP-el hanya bisa dibaca dengan SAM dari Ditjen Dukcapil; isi data dengan NIK atau foto KTP")

func (r pcscReader) Nama() string { return "pcsc" }

func (r pcscReader) pilihReader(ctx *scard.Context) (string, error) {
	names, err := ctx.ListReaders()
	if err != nil || len(names) == 0 {
		return "", errors.New("card reader tidak terhubung; periksa kabel USB reader")
	}
	for _, n := range names {
		if r.filter == "" || strings.Contains(strings.ToUpper(n), strings.ToUpper(r.filter)) {
			return n, nil
		}
	}
	return "", fmt.Errorf("reader %q tidak ditemukan (terdeteksi: %s)", r.filter, strings.Join(names, ", "))
}

func (r pcscReader) Status() Status {
	ctx, err := scard.EstablishContext()
	if err != nil {
		return Status{Pesan: "layanan Smart Card sistem tidak berjalan"}
	}
	defer ctx.Release()
	name, err := r.pilihReader(ctx)
	if err != nil {
		return Status{Pesan: err.Error()}
	}
	return Status{Reader: name, UID: true, Data: bacaDemografi != nil,
		Pesan: map[bool]string{true: "", false: "Data chip KTP-el menunggu SAM Dukcapil"}[bacaDemografi != nil]}
}

// tungguKartu menunggu kartu ditempel lalu menghubunginya.
func (r pcscReader) tungguKartu(c context.Context) (*scard.Context, *scard.Card, error) {
	ctx, err := scard.EstablishContext()
	if err != nil {
		return nil, nil, errors.New("layanan Smart Card sistem tidak berjalan")
	}
	name, err := r.pilihReader(ctx)
	if err != nil {
		ctx.Release()
		return nil, nil, err
	}
	// Batalkan penantian bila request HTTP selesai/habis waktu.
	stop := context.AfterFunc(c, func() { ctx.Cancel() })
	defer stop()
	rs := []scard.ReaderState{{Reader: name, CurrentState: scard.StateUnaware}}
	for {
		if err := ctx.GetStatusChange(rs, 500*time.Millisecond); err != nil && !errors.Is(err, scard.ErrTimeout) {
			ctx.Release()
			if c.Err() != nil {
				return nil, nil, c.Err()
			}
			return nil, nil, fmt.Errorf("gagal memantau reader: %w", err)
		}
		if rs[0].EventState&scard.StatePresent != 0 {
			break
		}
		if c.Err() != nil {
			ctx.Release()
			return nil, nil, c.Err()
		}
		rs[0].CurrentState = rs[0].EventState
	}
	card, err := ctx.Connect(name, scard.ShareShared, scard.ProtocolAny)
	if err != nil {
		ctx.Release()
		return nil, nil, fmt.Errorf("kartu tidak bisa dibaca, tempelkan ulang: %w", err)
	}
	return ctx, card, nil
}

func (r pcscReader) UID(c context.Context) (string, error) {
	ctx, card, err := r.tungguKartu(c)
	if err != nil {
		return "", err
	}
	defer ctx.Release()
	defer card.Disconnect(scard.LeaveCard)
	// GET DATA (UID) - perintah pseudo-APDU standar PC/SC untuk kartu contactless.
	resp, err := card.Transmit([]byte{0xFF, 0xCA, 0x00, 0x00, 0x00})
	if err != nil {
		return "", fmt.Errorf("gagal membaca UID kartu: %w", err)
	}
	if len(resp) < 2 || resp[len(resp)-2] != 0x90 || resp[len(resp)-1] != 0x00 {
		return "", fmt.Errorf("reader menolak perintah UID (%X)", resp)
	}
	return strings.ToUpper(hex.EncodeToString(resp[:len(resp)-2])), nil
}

func (r pcscReader) Baca(c context.Context) (*DataKTP, error) {
	if bacaDemografi == nil {
		// Pastikan dulu ada kartu agar petugas mendapat pesan yang jelas.
		if _, err := r.UID(c); err != nil {
			return nil, err
		}
		return nil, errButuhSAM
	}
	ctx, card, err := r.tungguKartu(c)
	if err != nil {
		return nil, err
	}
	defer ctx.Release()
	defer card.Disconnect(scard.LeaveCard)
	return bacaDemografi(card)
}

// bacaDemografi diisi setelah SAM dan SDK resmi tersedia: autentikasi kartu
// dengan SAM (slot SAM ACR1281U-C8) lalu baca berkas data demografi.
var bacaDemografi func(card *scard.Card) (*DataKTP, error)

func newPCSC(filter string) Reader { return pcscReader{filter: filter} }
