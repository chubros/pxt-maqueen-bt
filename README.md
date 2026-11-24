# Maqueen BT

Επέκταση MakeCode για το DFRobot Maqueen Plus V2/V3 **χωρίς τη βιβλιοθήκη ws2812b**, ώστε να δουλεύει το Bluetooth στο micro:bit: ασύρματο ανέβασμα με το ChuFlash και serial μέσω Bluetooth UART.

Βασίζεται στην επίσημη επέκταση `maqueenPlusV2` της DFRobot (άδεια MIT). Κρατάει το ίδιο namespace (`maqueenPlusV2`), οπότε τα υπάρχοντα προγράμματα δουλεύουν αν απλώς αλλάξεις επέκταση.

## Τι έχει
Μοτέρ, μπροστινά φώτα (και χρώμα στο V3), αισθητήρες γραμμής, υπέρηχος, αυτόματη ακολούθηση γραμμής και διασταυρώσεις (V3), PID απόσταση/γωνία (V3), ταχύτητα τροχών, φωτεινότητα. Οι υπέρυθρες (IR) και ο matrix lidar έρχονται όπως και στην επίσημη.

## Τι λείπει
Τα 4 RGB φωτάκια στο κάτω μέρος (θέλουν ws2812b, που σβήνει το Bluetooth).

## Χρήση
1. Στο MakeCode αφαίρεσε την επέκταση MaqueenPlusV2 και το radio.
2. Επεκτάσεις → επικόλλησε τη διεύθυνση του repository στο GitHub.
3. Πρόσθεσε την επέκταση **bluetooth** και στο «on start» βάλε **bluetooth uart service**.
4. Γρανάζι → Project Settings → **No Pairing Required** → Save.

Τα blocks είναι στα ελληνικά όταν το MakeCode είναι ρυθμισμένο στα Ελληνικά.

Made by Chubros · chubros@gmail.com
