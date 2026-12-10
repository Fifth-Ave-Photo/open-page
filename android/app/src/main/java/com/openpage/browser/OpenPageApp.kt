package com.openpage.browser

import android.app.Application

class OpenPageApp : Application() {
    lateinit var store: BrowserStore; private set
    override fun onCreate() {
        super.onCreate()
        PageShield.prepare(this)
        store = BrowserStore(this)
    }
}
