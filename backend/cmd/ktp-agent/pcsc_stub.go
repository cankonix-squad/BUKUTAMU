//go:build !(windows || (darwin && cgo))

package main

import (
	"context"
	"errors"
)

// Di Linux agen dibangun tanpa PC/SC agar CI tidak membutuhkan pcsclite.
// Kiosk memakai Windows; gunakan build Windows untuk reader sungguhan.
type pcscReader struct{}

var errTanpaPCSC = errors.New("mode pcsc hanya tersedia di build Windows/macOS")

func (pcscReader) Nama() string                           { return "pcsc" }
func (pcscReader) Status() Status                         { return Status{Pesan: errTanpaPCSC.Error()} }
func (pcscReader) UID(context.Context) (string, error)    { return "", errTanpaPCSC }
func (pcscReader) Baca(context.Context) (*DataKTP, error) { return nil, errTanpaPCSC }
func newPCSC(string) Reader                               { return pcscReader{} }
