// Maqueen V3 EASY: απλά ελληνικά blocks σε στυλ SPIKE
// Κρύβουν την αρχικοποίηση, το Bluetooth UART και τον LiDAR
// Made by Chubros

/**
 * Απλά blocks για το Maqueen Plus V3
 */
//% weight=110 color="#f0561d" icon="" block="Maqueen V3 EASY"
//% groups='["Κίνηση", "Αισθητήρες γραμμής", "Απόσταση", "Φως", "Φώτα", "ChuFlash", "Ρυθμίσεις"]'
namespace maqueenEasy {

    export enum Kateythinsi {
        //% block="μπροστά"
        Mprosta = 0,
        //% block="πίσω"
        Piso = 1
    }

    export enum Plevra {
        //% block="δεξιά"
        Dexia = 0,
        //% block="αριστερά"
        Aristera = 1
    }

    export enum Aisthitiras {
        //% block="αριστερός άκρος (L2)"
        L2 = 0,
        //% block="αριστερός (L1)"
        L1 = 1,
        //% block="μεσαίος (M)"
        M = 2,
        //% block="δεξιός (R1)"
        R1 = 3,
        //% block="δεξιός άκρος (R2)"
        R2 = 4
    }

    export enum PlevraLidar {
        //% block="μπροστά"
        Mprosta = 0,
        //% block="αριστερά"
        Aristera = 1,
        //% block="δεξιά"
        Dexia = 2
    }

    export enum Fota {
        //% block="και τα δύο"
        Ola = 3,
        //% block="αριστερό"
        Aristero = 1,
        //% block="δεξί"
        Dexi = 2
    }

    export enum Xroma {
        //% block="κόκκινο"
        Kokkino = 1,
        //% block="πράσινο"
        Prasino = 2,
        //% block="κίτρινο"
        Kitrino = 3,
        //% block="μπλε"
        Mple = 4,
        //% block="μωβ"
        Mov = 5,
        //% block="γαλάζιο"
        Galazio = 6,
        //% block="λευκό"
        Lefko = 7,
        //% block="σβηστό"
        Sbisto = 0
    }

    // ---------- εσωτερικά ----------
    let ready = false
    let fwdIsCW = true      // αν το «μπροστά» του PID πάει πίσω, άλλαξέ το με το block ρυθμίσεων
    let rightIsPlus = true  // αν το «δεξιά» του PID στρίβει αριστερά, άλλαξέ το με το block ρυθμίσεων
    let turnFactor = 100     // % διόρθωση στροφής (100 = καμία)
    let lastPos = 0
    let halted = false     // γίνεται true όταν πατηθεί ΣΤΟΠ στο ChuFlash
    let userHandler: (entoli: string) => void = null

    // Το Bluetooth UART ξεκινάει μόνο του, για να δουλεύει το serial του ChuFlash
    bluetooth.startUartService()
    // Στην εκκίνηση σταματάμε ό,τι είχε μείνει να γυρίζει (π.χ. μετά από reset)
    maqueenPlusV2.controlMotorStop(maqueenPlusV2.MyEnumMotor.AllMotor)

    function stopAll(): void {
        maqueenPlusV2.controlMotorStop(maqueenPlusV2.MyEnumMotor.AllMotor)
        maqueenPlusV2.pidControlStop()
        maqueenPlusV2.patrolling(maqueenPlusV2.Patrolling.OFF)
        maqueenPlusV2.setRgblLed(maqueenPlusV2.DirectionType.All, maqueenPlusV2.CarLightColors.Black)
    }

    // ΣΤΟΠ από το ChuFlash: σταματάει τις ρόδες και «παγώνει» όλα τα πορτοκαλί blocks
    // μέχρι να πατηθεί «Από την αρχή» στο ChuFlash ή το reset του micro:bit
    function halt(): void {
        stopAll()
        if (halted) return
        halted = true
        music.stopAllSounds()
        bluetooth.uartWriteLine("STOPPED")
        control.inBackground(function () {
            while (true) {
                maqueenPlusV2.controlMotorStop(maqueenPlusV2.MyEnumMotor.AllMotor)
                basic.showIcon(IconNames.No, 0)
                basic.pause(200)
            }
        })
    }

    // Όλες οι εντολές από το ChuFlash περνάνε από εδώ.
    // STOP και RESET τα κάνει η επέκταση, όλα τα άλλα πάνε στο «όταν έρθει εντολή από ChuFlash».
    bluetooth.onUartDataReceived(serial.delimiters(Delimiters.NewLine), function () {
        let e = bluetooth.uartReadUntil(serial.delimiters(Delimiters.NewLine))
        if (e == "STOP" || e == "stop" || e == "Stop") {
            halt()
        } else if (e == "RESET" || e == "reset" || e == "Reset") {
            stopAll()
            control.reset()
        } else if (userHandler && !halted) {
            userHandler(e)
        }
    })

    function ensure(): void {
        if (!ready) {
            ready = true
            maqueenPlusV2.I2CInit()
        }
    }

    function pct(v: number): number {
        return Math.round(Math.constrain(Math.abs(v), 0, 100) * 2.55)
    }

    function wheel(m: maqueenPlusV2.MyEnumMotor, v: number): void {
        // v από -100 έως 100, αρνητικό = πίσω
        if (halted) return
        if (v >= 0) maqueenPlusV2.controlMotor(m, maqueenPlusV2.MyEnumDir.Forward, pct(v))
        else maqueenPlusV2.controlMotor(m, maqueenPlusV2.MyEnumDir.Backward, pct(v))
    }

    // ---------- Κίνηση ----------

    // ταχύτητα % (0-100) -> επίπεδο PID 1-5
    function pidLevel(speed: number): number {
        return Math.constrain(Math.ceil(Math.abs(speed) / 20), 1, 5)
    }

    /**
     * Πηγαίνει μπροστά ή πίσω τόσα εκατοστά και σταματάει (μετράει τις ρόδες).
     * Πάτα το + για να διαλέξεις ταχύτητα.
     */
    //% block="πήγαινε %kat %cm cm||ταχύτητα %speed \\%"
    //% cm.defl=20 cm.min=1 cm.max=500
    //% speed.defl=40 speed.min=1 speed.max=100
    //% expandableArgumentMode="toggle"
    //% group="Κίνηση" weight=100
    export function pigaine(kat: Kateythinsi, cm: number, speed: number = 40): void {
        if (halted) return
        ensure()
        maqueenPlusV2.setPidSpeed(pidLevel(speed))
        let forward = kat == Kateythinsi.Mprosta
        let cw = forward == fwdIsCW
        maqueenPlusV2.pidControlDistance(cw ? maqueenPlusV2.SpeedDirection.SpeedCW : maqueenPlusV2.SpeedDirection.SpeedCCW,
            Math.round(Math.abs(cm)), maqueenPlusV2.MyInterruption.NotAllowed)
        basic.pause(100)
    }

    /**
     * Στρίβει επί τόπου τόσες μοίρες και σταματάει (μετράει τις ρόδες).
     * Πάτα το + για να διαλέξεις ταχύτητα.
     */
    //% block="στρίψε %pl %deg μοίρες||ταχύτητα %speed \\%"
    //% deg.defl=90 deg.min=1 deg.max=720
    //% speed.defl=40 speed.min=1 speed.max=100
    //% expandableArgumentMode="toggle"
    //% group="Κίνηση" weight=99
    export function stripse(pl: Plevra, deg: number, speed: number = 40): void {
        if (halted) return
        ensure()
        maqueenPlusV2.setPidSpeed(pidLevel(speed))
        let right = pl == Plevra.Dexia
        let sign = (right == rightIsPlus) ? 1 : -1
        // διόρθωση από τη ρύθμιση στροφής και σπάσιμο σε κομμάτια έως 180°
        // (το ρομπότ δέχεται έως 180° σε κάθε εντολή)
        let total = Math.round(Math.abs(deg) * turnFactor / 100)
        while (total > 0 && !halted) {
            let step = Math.min(total, 180)
            maqueenPlusV2.pidControlAngle(sign * step, maqueenPlusV2.MyInterruption.NotAllowed)
            total -= step
            basic.pause(100)
        }
    }

    /**
     * Ξεκινάει να κινείται μπροστά ή πίσω και συνεχίζει μέχρι το «σταμάτα»
     */
    //% block="ξεκίνα να κινείσαι %kat με ταχύτητα %speed \\%"
    //% speed.defl=50 speed.min=0 speed.max=100
    //% group="Κίνηση" weight=98
    export function kinisou(kat: Kateythinsi, speed: number): void {
        ensure()
        let v = kat == Kateythinsi.Mprosta ? Math.abs(speed) : -Math.abs(speed)
        wheel(maqueenPlusV2.MyEnumMotor.LeftMotor, v)
        wheel(maqueenPlusV2.MyEnumMotor.RightMotor, v)
    }

    /**
     * Κινείται με τιμόνι όπως στο SPIKE: 0 ευθεία, θετικό δεξιά, αρνητικό αριστερά, 100 στροφή επί τόπου
     */
    //% block="κινήσου με τιμόνι %steer ταχύτητα %speed \\%"
    //% steer.defl=0 steer.min=-100 steer.max=100
    //% speed.defl=50 speed.min=0 speed.max=100
    //% group="Κίνηση" weight=97
    export function timoni(steer: number, speed: number): void {
        ensure()
        let s = Math.constrain(steer, -100, 100)
        let left = speed
        let right = speed
        if (s > 0) right = speed * (1 - s / 50)
        else left = speed * (1 + s / 50)
        wheel(maqueenPlusV2.MyEnumMotor.LeftMotor, left)
        wheel(maqueenPlusV2.MyEnumMotor.RightMotor, right)
    }

    /**
     * Σταματάει τους κινητήρες
     */
    //% block="σταμάτα"
    //% group="Κίνηση" weight=96
    export function stamata(): void {
        ensure()
        maqueenPlusV2.controlMotorStop(maqueenPlusV2.MyEnumMotor.AllMotor)
    }

    /**
     * Περιμένει τόσα δευτερόλεπτα (π.χ. 0.5)
     */
    //% block="περίμενε %sec δευτερόλεπτα"
    //% sec.defl=1
    //% group="Κίνηση" weight=95
    export function perimene(sec: number): void {
        basic.pause(Math.max(0, sec) * 1000)
    }

    /**
     * Πόσο γρήγορα γυρίζει η ρόδα τώρα, σε cm ανά δευτερόλεπτο
     */
    //% block="ταχύτητα ρόδας %pl (cm/s)"
    //% group="Κίνηση" weight=94
    export function taxytitaRodas(pl: Plevra): number {
        ensure()
        return maqueenPlusV2.readRealTimeSpeed(pl == Plevra.Dexia ? maqueenPlusV2.DirectionType2.Right : maqueenPlusV2.DirectionType2.Left)
    }

    // ---------- Αισθητήρες γραμμής ----------

    /**
     * Αληθές όταν ο αισθητήρας βλέπει μαύρο
     */
    //% block="ο αισθητήρας %a βλέπει μαύρο"
    //% a.defl=maqueenEasy.Aisthitiras.M
    //% group="Αισθητήρες γραμμής" weight=90
    export function vlepeiMavro(a: Aisthitiras): boolean {
        ensure()
        let s = [maqueenPlusV2.MyEnumLineSensor.SensorL2, maqueenPlusV2.MyEnumLineSensor.SensorL1,
            maqueenPlusV2.MyEnumLineSensor.SensorM, maqueenPlusV2.MyEnumLineSensor.SensorR1,
            maqueenPlusV2.MyEnumLineSensor.SensorR2][a]
        return maqueenPlusV2.readLineSensorState(s) == 1
    }

    /**
     * Περιμένει μέχρι ο αισθητήρας να δει μαύρο (το ρομπότ συνεχίζει ό,τι έκανε)
     */
    //% block="περίμενε μέχρι ο αισθητήρας %a να δει μαύρο"
    //% a.defl=maqueenEasy.Aisthitiras.M
    //% group="Αισθητήρες γραμμής" weight=86
    export function perimeneMavro(a: Aisthitiras): void {
        while (!halted && !vlepeiMavro(a)) basic.pause(5)
    }

    /**
     * Αληθές όταν έστω και ένας από τους 5 αισθητήρες βλέπει μαύρο
     */
    //% block="βλέπει γραμμή"
    //% group="Αισθητήρες γραμμής" weight=89
    export function vlepeiGrammi(): boolean {
        for (let i = 0; i < 5; i++) {
            if (vlepeiMavro(i)) return true
        }
        return false
    }

    /**
     * Πού είναι η γραμμή: -100 τέρμα αριστερά, 0 στη μέση, 100 τέρμα δεξιά.
     * Αν χαθεί, θυμάται την τελευταία θέση.
     */
    //% block="θέση γραμμής"
    //% group="Αισθητήρες γραμμής" weight=88
    export function thesiGrammis(): number {
        let w = [-100, -50, 0, 50, 100]
        let sum = 0
        let n = 0
        for (let i = 0; i < 5; i++) {
            if (vlepeiMavro(i)) {
                sum += w[i]
                n++
            }
        }
        if (n > 0) lastPos = Math.round(sum / n)
        return lastPos
    }

    /**
     * Ακολουθεί τη μαύρη γραμμή για τόσα δευτερόλεπτα και σταματάει
     */
    //% block="ακολούθησε τη γραμμή για %sec δευτερόλεπτα ταχύτητα %speed \\%"
    //% sec.defl=5 speed.defl=40 speed.min=0 speed.max=100
    //% group="Αισθητήρες γραμμής" weight=87
    export function akolouthise(sec: number, speed: number): void {
        let t0 = control.millis()
        while (!halted && control.millis() - t0 < sec * 1000) {
            timoni(thesiGrammis() * 0.8, speed)
            basic.pause(5)
        }
        stamata()
    }

    /**
     * Πόσοι από τους 5 αισθητήρες βλέπουν μαύρο (0 έως 5)
     */
    //% block="πόσοι αισθητήρες βλέπουν μαύρο"
    //% group="Αισθητήρες γραμμής" weight=85
    export function posoiMavro(): number {
        let n = 0
        for (let i = 0; i < 5; i++) {
            if (vlepeiMavro(i)) n++
        }
        return n
    }

    /**
     * Αληθές όταν το ρομπότ είναι πάνω σε διασταύρωση ή σε χοντρή κάθετη γραμμή (4 ή 5 αισθητήρες στο μαύρο)
     */
    //% block="είναι σε διασταύρωση"
    //% group="Αισθητήρες γραμμής" weight=84
    export function diastavrosi(): boolean {
        return posoiMavro() >= 4
    }

    /**
     * Ακολουθεί τη γραμμή μέχρι την επόμενη διασταύρωση και σταματάει πάνω της
     */
    //% block="ακολούθησε τη γραμμή μέχρι διασταύρωση ταχύτητα %speed \\%"
    //% speed.defl=40 speed.min=0 speed.max=100
    //% group="Αισθητήρες γραμμής" weight=83
    export function mexriDiastavrosi(speed: number): void {
        // αν ξεκινάει πάνω σε διασταύρωση, πρώτα βγαίνει από αυτήν
        let t0 = control.millis()
        while (!halted && diastavrosi() && control.millis() - t0 < 1500) {
            timoni(0, speed)
            basic.pause(5)
        }
        while (!halted && !diastavrosi()) {
            timoni(thesiGrammis() * 0.8, speed)
            basic.pause(5)
        }
        stamata()
    }

    /**
     * Δείχνει στην κάτω σειρά της οθόνης ποιοι αισθητήρες βλέπουν μαύρο
     */
    //% block="δείξε τους αισθητήρες γραμμής στην οθόνη"
    //% group="Αισθητήρες γραμμής" weight=82
    export function deixeGrammi(): void {
        for (let i = 0; i < 5; i++) {
            if (vlepeiMavro(i)) led.plot(i, 4)
            else led.unplot(i, 4)
        }
    }

    // ---------- Απόσταση (Matrix LiDAR) ----------
    let lidarState = 0   // 0 δεν ξεκίνησε, 1 λειτουργεί, 2 δεν βρέθηκε
    let lidarAddr = 0
    let dL = 0
    let dF = 0
    let dR = 0

    function probeLidar(addr: number): boolean {
        let b = pins.createBuffer(8)
        b[0] = 0x55
        b[1] = 0
        b[2] = 5
        b[3] = 1
        b[4] = 1
        b[5] = 0
        b[6] = 0
        b[7] = 4
        pins.i2cWriteBuffer(addr, b)
        basic.pause(10)
        let t = control.millis()
        while (control.millis() - t < 300) {
            let st = pins.i2cReadNumber(addr, NumberFormat.UInt8LE)
            if (st == 0x53 || st == 0x63) {
                pins.i2cReadNumber(addr, NumberFormat.UInt8LE)
                let lb = pins.i2cReadBuffer(addr, 2)
                let len = lb[1] << 8 | lb[0]
                if (len > 0 && len < 32) pins.i2cReadBuffer(addr, len)
                return true
            }
            basic.pause(5)
        }
        return false
    }

    function ensureLidar(): void {
        if (lidarState != 0) return
        ensure()
        lidarState = 2
        let t0 = control.millis()
        let found = false
        while (!found && control.millis() - t0 < 4000) {
            for (let a = 0x30; a <= 0x33; a++) {
                if (!found && probeLidar(a)) {
                    found = true
                    lidarAddr = a
                }
            }
        }
        if (!found) return
        lidarState = 1
        control.inBackground(function () {
            matrixLidarDistance.initialize(lidarAddr, matrixLidarDistance.Matrix.OBS)
            matrixLidarDistance.setObstacleDistance(200)
            while (true) {
                matrixLidarDistance.getData()
                dL = matrixLidarDistance.getObstacleDistance(matrixLidarDistance.ObstacleSide.Left)
                dF = matrixLidarDistance.getObstacleDistance(matrixLidarDistance.ObstacleSide.Front)
                dR = matrixLidarDistance.getObstacleDistance(matrixLidarDistance.ObstacleSide.Right)
                basic.pause(50)
            }
        })
        basic.pause(300)
    }

    /**
     * Απόσταση σε cm από το εμπόδιο (βλέπει μέχρι περίπου 20 cm). Αν δεν βλέπει τίποτα δίνει 99.
     */
    //% block="απόσταση %pl (cm)"
    //% group="Απόσταση" weight=80
    export function apostasi(pl: PlevraLidar): number {
        ensureLidar()
        let mm = pl == PlevraLidar.Mprosta ? dF : (pl == PlevraLidar.Aristera ? dL : dR)
        if (lidarState != 1 || mm <= 0) return 99
        return Math.round(mm / 10)
    }

    /**
     * Αληθές όταν υπάρχει εμπόδιο μπροστά πιο κοντά από τόσα cm
     */
    //% block="εμπόδιο μπροστά πιο κοντά από %cm cm"
    //% cm.defl=10 cm.min=2 cm.max=20
    //% group="Απόσταση" weight=79
    export function empodio(cm: number): boolean {
        return apostasi(PlevraLidar.Mprosta) < cm
    }

    /**
     * Περιμένει μέχρι να βρεθεί εμπόδιο μπροστά πιο κοντά από τόσα cm
     */
    //% block="περίμενε μέχρι εμπόδιο μπροστά πιο κοντά από %cm cm"
    //% cm.defl=10 cm.min=2 cm.max=20
    //% group="Απόσταση" weight=78
    export function perimeneEmpodio(cm: number): void {
        while (!halted && !empodio(cm)) basic.pause(20)
    }

    /**
     * Αληθές όταν υπάρχει εμπόδιο σε αυτή την πλευρά πιο κοντά από τόσα cm
     */
    //% block="εμπόδιο %pl πιο κοντά από %cm cm"
    //% cm.defl=10 cm.min=2 cm.max=20
    //% group="Απόσταση" weight=77
    export function empodioPlevra(pl: PlevraLidar, cm: number): boolean {
        return apostasi(pl) < cm
    }

    /**
     * Η απόσταση του πιο κοντινού εμποδίου από τις τρεις πλευρές (99 αν δεν βλέπει τίποτα)
     */
    //% block="κοντινότερο εμπόδιο (cm)"
    //% group="Απόσταση" weight=76
    export function kontinotero(): number {
        return Math.min(apostasi(PlevraLidar.Mprosta), Math.min(apostasi(PlevraLidar.Aristera), apostasi(PlevraLidar.Dexia)))
    }

    /**
     * Αληθές όταν από αυτή την πλευρά ο δρόμος είναι πιο ανοιχτός από την άλλη
     */
    //% block="πιο ελεύθερη πλευρά είναι η %pl"
    //% group="Απόσταση" weight=75
    export function eleytheri(pl: Plevra): boolean {
        let a = apostasi(PlevraLidar.Aristera)
        let d = apostasi(PlevraLidar.Dexia)
        return pl == Plevra.Dexia ? d >= a : a > d
    }

    /**
     * Ραντάρ: δείχνει στην οθόνη πόσο κοντά είναι τα εμπόδια αριστερά, μπροστά και δεξιά. Όσο ψηλότερη η στήλη, τόσο πιο κοντά.
     */
    //% block="δείξε το ραντάρ στην οθόνη"
    //% group="Απόσταση" weight=74
    export function radar(): void {
        let vals = [apostasi(PlevraLidar.Aristera), apostasi(PlevraLidar.Mprosta), apostasi(PlevraLidar.Dexia)]
        let cols = [[0, 1], [2], [3, 4]]
        for (let k = 0; k < 3; k++) {
            let level = vals[k] >= 99 ? 0 : Math.constrain(Math.ceil((22 - vals[k]) / 4), 1, 5)
            for (let x of cols[k]) {
                for (let y = 0; y < 5; y++) {
                    if (4 - y < level) led.plot(x, y)
                    else led.unplot(x, y)
                }
            }
        }
    }

    /**
     * Έτοιμη συμπεριφορά: πηγαίνει μπροστά και αποφεύγει μόνο του τα εμπόδια για τόσα δευτερόλεπτα
     */
    //% block="απόφυγε εμπόδια για %sec δευτερόλεπτα ταχύτητα %speed \\%"
    //% sec.defl=20 speed.defl=40 speed.min=0 speed.max=100
    //% group="Απόσταση" weight=73
    export function apofygi(sec: number, speed: number): void {
        let t0 = control.millis()
        while (!halted && control.millis() - t0 < sec * 1000) {
            if (empodio(12)) {
                stamata()
                fota(Fota.Ola, Xroma.Kitrino)
                stripse(eleytheri(Plevra.Dexia) ? Plevra.Dexia : Plevra.Aristera, 60)
            } else {
                fota(Fota.Ola, Xroma.Prasino)
                kinisou(Kateythinsi.Mprosta, speed)
            }
            basic.pause(20)
        }
        stamata()
        fota(Fota.Ola, Xroma.Sbisto)
    }

    /**
     * Έτοιμη συμπεριφορά: ακολουθεί το χέρι σου κρατώντας απόσταση περίπου 10 cm
     */
    //% block="ακολούθησε το χέρι για %sec δευτερόλεπτα"
    //% sec.defl=20
    //% group="Απόσταση" weight=72
    export function akolouthiseXeri(sec: number): void {
        let t0 = control.millis()
        while (!halted && control.millis() - t0 < sec * 1000) {
            let d = apostasi(PlevraLidar.Mprosta)
            let a = apostasi(PlevraLidar.Aristera)
            let r = apostasi(PlevraLidar.Dexia)
            if (d >= 99 && a >= 99 && r >= 99) {
                stamata()
            } else {
                let v = d >= 99 ? 0 : Math.constrain((d - 10) * 8, -60, 60)
                let steer = 0
                if (a < r - 2) steer = -40
                else if (r < a - 2) steer = 40
                if (Math.abs(d - 10) <= 1 && steer == 0) stamata()
                else if (v == 0) timoni(steer > 0 ? 100 : -100, 30)
                else timoni(v > 0 ? steer : -steer, v)
            }
            basic.pause(30)
        }
        stamata()
    }

    // ---------- Φως ----------

    /**
     * Πόσο φως βλέπει ο αισθητήρας φωτός αριστερά ή δεξιά (μεγαλύτερος αριθμός = περισσότερο φως)
     */
    //% block="φως %pl"
    //% group="Φως" weight=72
    export function fos(pl: Plevra): number {
        ensure()
        return maqueenPlusV2.readLightIntensity(pl == Plevra.Dexia ? maqueenPlusV2.DirectionType2.Right : maqueenPlusV2.DirectionType2.Left)
    }

    /**
     * Αληθές όταν αυτή η πλευρά βλέπει περισσότερο φως από την άλλη
     */
    //% block="πιο φωτεινή πλευρά είναι η %pl"
    //% group="Φως" weight=71
    export function fwteinoteri(pl: Plevra): boolean {
        let a = fos(Plevra.Aristera)
        let d = fos(Plevra.Dexia)
        return pl == Plevra.Dexia ? d > a : a >= d
    }

    // ---------- Φώτα ----------

    /**
     * Ανάβει τα μπροστινά φώτα με ένα χρώμα
     */
    //% block="φώτα %f %x"
    //% group="Φώτα" weight=70
    export function fota(f: Fota, x: Xroma): void {
        if (halted) return
        ensure()
        maqueenPlusV2.setRgblLed(<maqueenPlusV2.DirectionType><number>f, <maqueenPlusV2.CarLightColors><number>x)
    }

    /**
     * Φλας: αναβοσβήνει κίτρινο το φως της πλευράς τόσες φορές
     */
    //% block="φλας %pl %fores φορές"
    //% fores.defl=3
    //% group="Φώτα" weight=69
    export function flas(pl: Plevra, fores: number): void {
        let f = pl == Plevra.Dexia ? Fota.Dexi : Fota.Aristero
        for (let i = 0; i < fores && !halted; i++) {
            fota(f, Xroma.Kitrino)
            basic.pause(250)
            fota(f, Xroma.Sbisto)
            basic.pause(250)
        }
    }

    /**
     * Φώτα περιπολικού (κόκκινο-μπλε) για τόσα δευτερόλεπτα
     */
    //% block="φώτα περιπολικού για %sec δευτερόλεπτα"
    //% sec.defl=3
    //% group="Φώτα" weight=68
    export function peripoliko(sec: number): void {
        let t0 = control.millis()
        while (!halted && control.millis() - t0 < sec * 1000) {
            fota(Fota.Aristero, Xroma.Kokkino)
            fota(Fota.Dexi, Xroma.Mple)
            basic.pause(200)
            fota(Fota.Aristero, Xroma.Mple)
            fota(Fota.Dexi, Xroma.Kokkino)
            basic.pause(200)
        }
        fota(Fota.Ola, Xroma.Sbisto)
    }

    // ---------- ChuFlash ----------

    /**
     * Στέλνει μια τιμή στο ChuFlash για γράφημα. Το όνομα μόνο με λατινικά γράμματα!
     */
    //% block="στείλε στο ChuFlash %onoma = %timi"
    //% onoma.defl="apostasi"
    //% group="ChuFlash" weight=60
    export function steile(onoma: string, timi: number): void {
        bluetooth.uartWriteLine(onoma + ":" + timi)
    }

    /**
     * Τρέχει όταν γράψεις μια εντολή στο ChuFlash και πατήσεις Enter
     */
    //% block="όταν έρθει εντολή από ChuFlash"
    //% draggableParameters="reporter"
    //% group="ChuFlash" weight=59
    export function otanEntoli(handler: (entoli: string) => void): void {
        // η ανάγνωση γίνεται πάνω πάνω, για να δουλεύει πάντα και το ΣΤΟΠ
        userHandler = handler
    }

    // ---------- Ρυθμίσεις ----------

    /**
     * Αν το «πήγαινε μπροστά» πηγαίνει πίσω ή το «στρίψε δεξιά» στρίβει αριστερά, γύρισέ το εδώ
     */
    //% block="ρύθμιση: αντίστροφη κίνηση %piso αντίστροφη στροφή %strofi"
    //% group="Ρυθμίσεις" weight=10 advanced=true
    export function rythmisi(piso: boolean, strofi: boolean): void {
        fwdIsCW = !piso
        rightIsPlus = !strofi
    }

    /**
     * Αν το «στρίψε» στρίβει λιγότερο ή περισσότερο απ' ό,τι πρέπει, διόρθωσέ το εδώ.
     * Π.χ. αν στο 180 στρίβει μόνο 170, βάλε 106 (180 / 170 × 100).
     */
    //% block="ρύθμιση: διόρθωση στροφής %pososto \\%"
    //% pososto.defl=100 pososto.min=70 pososto.max=130
    //% group="Ρυθμίσεις" weight=9 advanced=true
    export function rythmisiStrofis(pososto: number): void {
        turnFactor = Math.constrain(pososto, 70, 130)
    }
}
