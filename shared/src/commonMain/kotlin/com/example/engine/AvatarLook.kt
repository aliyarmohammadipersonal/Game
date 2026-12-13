package com.example.engine

import androidx.compose.ui.graphics.Color
import com.example.data.AvatarAppearance
import com.example.data.AvatarPalette
import com.example.data.CatAvatarPalette

/**
 * [AvatarAppearance] resolved to Compose colours once, so renderers read plain fields every frame
 * instead of allocating colours or looking up palettes.
 */
class AvatarLook private constructor(val appearance: AvatarAppearance) {
    private val skinSwatch = AvatarPalette.skinTones[appearance.skinTone]
    private val hairSwatch = AvatarPalette.hairColors[appearance.hairColor]
    val species = appearance.species
    val isCat: Boolean get() = species.isCat
    val catColors = CatAvatarPalette.forSpecies(species)

    val skin = Color(catColors?.fur ?: skinSwatch.base)
    val skinShadow = Color(catColors?.shadow ?: skinSwatch.shadow)
    val hair = Color(catColors?.fur ?: hairSwatch.base)
    val hairHighlight = Color(catColors?.highlight ?: hairSwatch.highlight)
    val hairShadow = Color(catColors?.shadow ?: hairSwatch.shadow)
    val longHair: Boolean get() = appearance.longHair
    val wearsDress: Boolean get() = appearance.wearsDress

    companion object {
        val DEFAULT_A = AvatarLook(AvatarAppearance.DEFAULT_A)
        val DEFAULT_B = AvatarLook(AvatarAppearance.DEFAULT_B)
        val ALI = AvatarLook(AvatarAppearance.ALI)
        val HANIYEH = AvatarLook(AvatarAppearance.HANIYEH)

        fun defaultFor(isSlotB: Boolean): AvatarLook = if (isSlotB) DEFAULT_B else DEFAULT_A
        fun featuredFor(isSlotB: Boolean): AvatarLook = if (isSlotB) HANIYEH else ALI

        fun of(appearance: AvatarAppearance): AvatarLook = when (val a = appearance.normalized()) {
            AvatarAppearance.DEFAULT_A -> DEFAULT_A
            AvatarAppearance.DEFAULT_B -> DEFAULT_B
            AvatarAppearance.ALI -> ALI
            AvatarAppearance.HANIYEH -> HANIYEH
            else -> AvatarLook(a)
        }
    }
}
