package com.example

import com.example.data.AvatarAppearance
import com.example.data.AvatarPalette
import com.example.data.AvatarSpecies
import com.example.data.CatAvatarPalette
import com.example.data.InMemoryKeyValueStorage
import com.example.data.PersonalProfile
import com.example.data.PreferencesManager
import com.example.engine.AvatarLook
import com.example.engine.PixelFont
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class CatCharactersTest {
    @Test
    fun featuredNamesAndCoatsAreDistinct() {
        assertEquals("علی", PersonalProfile.DEFAULT_NAME_A)
        assertEquals("حانیه", PersonalProfile.DEFAULT_NAME_B)
        assertEquals(AvatarSpecies.BLACK_CAT, AvatarAppearance.ALI.species)
        assertEquals(AvatarSpecies.WHITE_CAT, AvatarAppearance.HANIYEH.species)
        assertTrue(AvatarSpecies.BLACK_CAT.isCat)
        assertTrue(AvatarSpecies.WHITE_CAT.isCat)
        assertFalse(AvatarSpecies.HUMAN.isCat)
        assertNotEquals(CatAvatarPalette.BLACK.fur, CatAvatarPalette.WHITE.fur)
        assertNotEquals(CatAvatarPalette.BLACK.eye, CatAvatarPalette.WHITE.eye)
        assertEquals(AvatarAppearance.ALI, AvatarAppearance.featuredFor(false))
        assertEquals(AvatarAppearance.HANIYEH, AvatarAppearance.featuredFor(true))
    }

    @Test
    fun namedCharactersUseTheFeaturedLooksWithoutChangingHumanDefaults() {
        val a = com.example.engine.PixelCharacter(false, "علی", 0f, 0f)
        val b = com.example.engine.PixelCharacter(true, "حانیه", 0f, 0f)
        assertEquals(AvatarLook.ALI, a.look)
        assertEquals(AvatarLook.HANIYEH, b.look)
        assertEquals(AvatarLook.DEFAULT_A, com.example.engine.PixelCharacter(false, "Alex", 0f, 0f).look)
        assertEquals(AvatarLook.DEFAULT_B, com.example.engine.PixelCharacter(true, "Sam", 0f, 0f).look)
    }

    @Test
    fun newPreferencesUseCatsAndExplicitHumanChoicesStayHuman() {
        val storage = InMemoryKeyValueStorage()
        val prefs = PreferencesManager(storage)
        assertEquals(AvatarAppearance.ALI, prefs.getAvatarAppearance(false))
        assertEquals(AvatarAppearance.HANIYEH, prefs.getAvatarAppearance(true))
        assertEquals("علی", prefs.boyfriendName)
        assertEquals("حانیه", prefs.girlfriendName)
        assertEquals("علی & حانیه", prefs.getWidgetData().coupleNames)
        prefs.setAvatarAppearance(false, AvatarAppearance.DEFAULT_A)
        assertEquals(AvatarAppearance.DEFAULT_A, PreferencesManager(storage).getAvatarAppearance(false))
        assertEquals(AvatarAppearance.HANIYEH, prefs.getAvatarAppearance(true))
        prefs.boyfriendName = "Alex"
        assertEquals("Alex", PreferencesManager(storage).boyfriendName)
    }

    @Test
    fun legacyAppearanceKeysStayHumanAndUnknownSpeciesIsSafe() {
        val storage = InMemoryKeyValueStorage()
        storage.putInt("avatar_a_skin", 6)
        storage.putInt("avatar_a_hair_color", 4)
        storage.putBoolean("avatar_a_long_hair", true)
        storage.putBoolean("avatar_a_wears_dress", false)
        assertEquals(AvatarAppearance(6, 4, true, false), PreferencesManager(storage).getAvatarAppearance(false))
        val partial = InMemoryKeyValueStorage()
        partial.putBoolean("avatar_a_long_hair", true)
        partial.putBoolean("avatar_b_wears_dress", false)
        assertEquals(AvatarSpecies.HUMAN, PreferencesManager(partial).getAvatarAppearance(false).species)
        assertTrue(PreferencesManager(partial).getAvatarAppearance(false).longHair)
        assertEquals(AvatarSpecies.HUMAN, PreferencesManager(partial).getAvatarAppearance(true).species)
        assertFalse(PreferencesManager(partial).getAvatarAppearance(true).wearsDress)
        storage.putString("avatar_b_species", "future_species")
        assertEquals(AvatarSpecies.HUMAN, PreferencesManager(storage).getAvatarAppearance(true).species)
        assertEquals(AvatarSpecies.HUMAN, AvatarSpecies.fromStored(null))
    }

    @Test
    fun cachedLooksPreserveCoatsAndNormalization() {
        assertEquals(AvatarLook.ALI, AvatarLook.of(AvatarAppearance.ALI))
        assertEquals(AvatarLook.HANIYEH, AvatarLook.of(AvatarAppearance.HANIYEH))
        assertNotNull(AvatarLook.ALI.catColors)
        val normalized = AvatarAppearance(99, -4, true, false, AvatarSpecies.BLACK_CAT).normalized()
        assertEquals(AvatarPalette.skinTones.lastIndex, normalized.skinTone)
        assertEquals(0, normalized.hairColor)
        assertEquals(AvatarSpecies.BLACK_CAT, normalized.species)
    }

    @Test
    fun persianNamesHaveWorldFontGlyphs() {
        for (name in listOf("علی", "حانیه")) {
            for (ch in name) {
                assertTrue(PixelFont.Large.glyphs.containsKey(ch), "Missing large glyph: $ch")
                assertTrue(PixelFont.Small.glyphs.containsKey(ch), "Missing small glyph: $ch")
            }
        }
    }
}
